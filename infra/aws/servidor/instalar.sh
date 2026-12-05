#!/usr/bin/env bash
# =============================================================================
# Instala o actualiza, con Docker, la base de datos y la API del SIG del grupo 3:
#   sig-db : PostgreSQL 17 + PostGIS 3.5 + pgRouting 3.7 (solo dentro de la red de Docker:
#            no publica ningún puerto, ni siquiera en la propia máquina)
#   sig-api: PostgREST (API REST de solo lectura, rol «anon») en el puerto 3000
#   sig-web: solo con nombre propio (p. ej. DuckDNS): Caddy con https de Let's Encrypt en 80/443;
#            /rest/* va a la API y el resto a CloudFront (la misma página)
# Carga db/01 (solo la primera vez), 02, 03 y los permisos. Se puede ejecutar las veces que haga falta.
#
#   Uso (en el servidor, como root):
#     bash instalar.sh [bucket-para-respaldos] [región] [nombre-propio] [dominio-de-cloudfront]
#   Lo ejecuta infra/aws/desplegar.sh a través de AWS Systems Manager.
# =============================================================================
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"            # carpeta con este script y los .sql
BUCKET="${1:-}"
REGION="${2:-${AWS_DEFAULT_REGION:-us-east-1}}"
DOMINIO="${3:-}"
CLOUDFRONT="${4:-}"
IMG_DB="pgrouting/pgrouting:17-3.5-3.7.3"
IMG_API="postgrest/postgrest:v16.6"
IMG_WEB="caddy:2-alpine"
BASE=sig
RED=sig
SECRETOS="${SIG_SECRETOS:-/etc/sig/secretos.env}"   # contraseñas generadas aquí; nunca salen del servidor
PUERTO_API="${PUERTO_API:-3000}"

# ---- contraseñas (se generan una sola vez, solo las lee root)
mkdir -p "$(dirname "$SECRETOS")"
if [ ! -s "$SECRETOS" ]; then
  ( umask 077
    printf 'POSTGRES_PASSWORD=%s\nAUTHENTICATOR_PASSWORD=%s\n' "$(openssl rand -hex 24)" "$(openssl rand -hex 24)" > "$SECRETOS" )
fi
# shellcheck disable=SC1090
. "$SECRETOS"

# ---- base de datos
docker network inspect "$RED" >/dev/null 2>&1 || docker network create "$RED" >/dev/null
if ! docker container inspect sig-db >/dev/null 2>&1; then
  echo "== Creando el contenedor de la base ($IMG_DB)"
  docker run -d --name sig-db --network "$RED" --restart unless-stopped \
    -e POSTGRES_PASSWORD="$POSTGRES_PASSWORD" -e POSTGRES_DB="$BASE" \
    -v sig-pgdata:/var/lib/postgresql/data --memory 640m \
    "$IMG_DB" -c shared_buffers=96MB -c max_connections=40 >/dev/null
fi
docker start sig-db >/dev/null
echo "== Esperando a PostgreSQL"
# Por TCP: el servidor temporal que la imagen usa al inicializar la base solo escucha en el socket.
for _ in $(seq 1 120); do
  docker exec sig-db pg_isready -q -h 127.0.0.1 -U postgres -d "$BASE" && break
  sleep 2
done

sql() { docker exec -i sig-db psql -v ON_ERROR_STOP=1 -q -X -U postgres -d "$BASE" "$@"; }

echo "== Cargando el modelo y los datos"
sql < "$DIR/00_compat.sql"
printf "alter role authenticator password '%s';\n" "$AUTHENTICATOR_PASSWORD" | sql
if [ "$(sql -tAc "select to_regclass('public.ambiente') is not null")" != "t" ]; then
  echo "   01_modelo_comun.sql (primera vez)"
  sql < "$DIR/01_modelo_comun.sql"
fi
sql < "$DIR/02_datos_rect3.sql"
sql < "$DIR/03_consultas_rect3.sql"
sql < "$DIR/04_permisos.sql"
echo "   ambientes del grupo 3: $(sql -tAc 'select count(*) from public.ambiente where grupo_id = 3')"

# ---- API (se vuelve a crear en cada despliegue: no guarda nada)
echo "== Iniciando la API ($IMG_API)"
docker rm -f sig-api >/dev/null 2>&1 || true
docker run -d --name sig-api --network "$RED" --restart unless-stopped -p "$PUERTO_API:3000" --memory 160m \
  -e PGRST_DB_URI="postgres://authenticator:${AUTHENTICATOR_PASSWORD}@sig-db:5432/${BASE}" \
  -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_DB_SCHEMAS=public \
  -e PGRST_DB_EXTRA_SEARCH_PATH=extensions \
  -e PGRST_DB_MAX_ROWS=10000 \
  -e PGRST_OPENAPI_MODE=disabled \
  "$IMG_API" >/dev/null

for _ in $(seq 1 30); do
  if curl -sf -o /dev/null -X POST "http://127.0.0.1:$PUERTO_API/rpc/rect3_capas" \
      -H 'Content-Type: application/json' -d '{"p_grupo": 3}'; then
    echo "== API lista en el puerto $PUERTO_API"
    break
  fi
  sleep 2
done

# ---- nombre propio con https (opcional)
if [ -n "$DOMINIO" ] && [ -n "$CLOUDFRONT" ]; then
  echo "== https en $DOMINIO ($IMG_WEB)"
  cat > /opt/sig-Caddyfile <<EOF
# Generado por instalar.sh. El certificado lo pide y renueva Caddy (Let's Encrypt).
$DOMINIO {
	encode zstd gzip
	# La API, en el mismo servidor (sin pasar por CloudFront)
	handle_path /rest/* {
		reverse_proxy sig-api:3000
	}
	# La página: la misma que publica CloudFront
	handle {
		reverse_proxy https://$CLOUDFRONT {
			header_up Host {upstream_hostport}
		}
	}
	header {
		Strict-Transport-Security "max-age=31536000"
		X-Content-Type-Options "nosniff"
		X-Frame-Options "SAMEORIGIN"
		Referrer-Policy "strict-origin-when-cross-origin"
		-Server
		-Via
	}
}
EOF
  docker rm -f sig-web >/dev/null 2>&1 || true
  docker run -d --name sig-web --network "$RED" --restart unless-stopped --memory 128m \
    -p 80:80 -p 443:443 -p 443:443/udp \
    -v /opt/sig-Caddyfile:/etc/caddy/Caddyfile:ro -v sig-caddy-datos:/data -v sig-caddy-config:/config \
    "$IMG_WEB" >/dev/null
  echo "   Si el nombre ya apunta a esta IP, el certificado sale en menos de un minuto; si no, Caddy reintenta solo."
else
  docker rm -f sig-web >/dev/null 2>&1 || true
fi

# ---- respaldo diario de la base a S3 (systemd; solo en el servidor)
if [ -n "$BUCKET" ] && command -v systemctl >/dev/null; then
  cat > /etc/systemd/system/sig-respaldo.service <<EOF
[Unit]
Description=Respaldo diario de la base del SIG (pg_dump a S3)
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
Environment=AWS_DEFAULT_REGION=${REGION}
ExecStart=/bin/bash -c 'set -o pipefail; docker exec sig-db pg_dump -U postgres -Fc ${BASE} | aws s3 cp - s3://${BUCKET}/respaldos/sig-\$\$(date -u +%%F).dump'
EOF
  cat > /etc/systemd/system/sig-respaldo.timer <<'EOF'
[Unit]
Description=Respaldo diario de la base del SIG

[Timer]
OnCalendar=*-*-* 07:00:00 UTC
Persistent=true

[Install]
WantedBy=timers.target
EOF
  systemctl daemon-reload
  systemctl enable --now sig-respaldo.timer >/dev/null
  echo "== Respaldo diario activado: s3://${BUCKET}/respaldos/ (se borran a los 30 días)"
fi
echo "== Listo"
