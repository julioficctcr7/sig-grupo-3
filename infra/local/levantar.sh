#!/usr/bin/env bash
# =============================================================================
# Levanta en esta computadora la misma base y la misma API que en AWS, y la app para probarlas:
#   sig-db         PostgreSQL 17 + PostGIS + pgRouting (la misma imagen que en AWS)
#   sig-api        PostgREST de solo lectura en http://localhost:3001
#   sig-web-local  la app de web/ en http://localhost:8643, con /rest → sig-api (como en AWS)
# Instala con el mismo infra/aws/servidor/instalar.sh que usa el servidor: lo que pasa aquí pasa en AWS.
# Al final corre las pruebas (infra/probar.sh). GitHub Actions hace exactamente esto antes de desplegar.
#
#   Requisitos: Docker (Docker Desktop en Windows) y bash (Git Bash).
#   Uso:        bash infra/local/levantar.sh           levantar o actualizar, y probar
#               bash infra/local/levantar.sh detener   apagar los contenedores (los datos quedan)
#   Variables:  PUERTO_WEB (8643), PUERTO_API (3001)
# =============================================================================
set -euo pipefail
export MSYS_NO_PATHCONV=1                         # Git Bash: no tocar rutas como /srv
cd "$(dirname "$0")/../.."                        # raíz del proyecto
PUERTO_WEB="${PUERTO_WEB:-8643}"
export PUERTO_API="${PUERTO_API:-3001}"
export SIG_SECRETOS="$PWD/.local/secretos.env"    # contraseñas locales (no se suben a git)

if [ "${1:-}" = detener ]; then
  docker stop sig-web-local sig-api sig-db >/dev/null 2>&1 || true
  echo "Detenidos. Para volver a levantarlos: bash infra/local/levantar.sh"
  exit 0
fi
command -v docker >/dev/null 2>&1 || { echo "Falta Docker: https://www.docker.com/products/docker-desktop/" >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker no está corriendo (abrir Docker Desktop)" >&2; exit 1; }

# Los mismos archivos que se instalan en el servidor, con finales de línea de Linux.
DIR=.local/servidor
rm -rf "$DIR"; mkdir -p "$DIR"
for f in infra/aws/servidor/* db/01_modelo_comun.sql db/02_datos_rect3.sql db/03_consultas_rect3.sql; do
  sed 's/\r$//' "$f" > "$DIR/$(basename "$f")"
done
bash "$DIR/instalar.sh"                           # sin bucket ni dominio: sin respaldos ni https

# La app, con la API en el mismo origen (/rest), como en AWS.
RAIZ=$(pwd -W 2>/dev/null || pwd)                 # Git Bash: ruta de Windows para Docker
echo "== App en http://localhost:$PUERTO_WEB"
docker rm -f sig-web-local >/dev/null 2>&1 || true
docker run -d --name sig-web-local --network sig --restart unless-stopped -p "$PUERTO_WEB:80" \
  -v "$RAIZ/web:/srv:ro" \
  -v "$RAIZ/infra/local/Caddyfile:/etc/caddy/Caddyfile:ro" \
  -v "$RAIZ/infra/local/config.js:/etc/sig-local/js/config.js:ro" \
  caddy:2-alpine >/dev/null

bash infra/probar.sh "http://localhost:$PUERTO_WEB"
echo
echo "Abrir http://localhost:$PUERTO_WEB  (arriba debe decir «Base: PostgreSQL local (Docker)»)"
