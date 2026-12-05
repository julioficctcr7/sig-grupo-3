#!/usr/bin/env bash
# =============================================================================
# Pruebas de la app y de la API: las mismas en local (infra/local/levantar.sh), en GitHub Actions
# y contra AWS (infra/aws/desplegar.sh). Termina con error si alguna falla.
#
#   Uso: bash infra/probar.sh [dirección]        por defecto http://localhost:8643
# =============================================================================
set -uo pipefail
URL="${1:-http://localhost:8643}"; URL="${URL%/}"
FALLAS=0
ok()  { printf '  ok   %s\n' "$1"; }
mal() { printf '  MAL  %s\n' "$1"; FALLAS=$((FALLAS + 1)); }
rpc() { curl -s --max-time 20 -X POST "$URL/rest/rpc/$1" -H 'Content-Type: application/json' -d "$2"; }
estado() { curl -s --max-time 20 -o /dev/null -w '%{http_code}' "$@"; }

echo "== Pruebas en $URL"
for _ in $(seq 1 15); do curl -sf --max-time 5 -o /dev/null "$URL/" && break; sleep 2; done

# ---- la página
curl -sf "$URL/" | grep -q 'SIG UAGRM' && ok "la página abre" || mal "la página no abre"
curl -sf "$URL/js/config.js" | grep -qE "REST_URL: *'/rest'" && ok "la app usa la API del mismo origen (/rest)" || mal "js/config.js no apunta a /rest"
[ "$(estado "$URL/data/plano.js")" = 200 ] && ok "capa del plano de la planta baja" || mal "falta data/plano.js"
[ "$(estado "$URL/r360/escenas.js")" = 200 ] && ok "índice del recorrido 360°" || mal "falta r360/escenas.js"

# ---- la API (funciones de db/03_consultas_rect3.sql)
R=$(rpc rect3_capas '{"p_grupo": 3}')
if echo "$R" | grep -q '"ambientes"'; then ok "rect3_capas: $(echo "$R" | grep -o '"codigo"' | wc -l | tr -d ' ') elementos del grupo 3"; else mal "rect3_capas no responde: ${R:0:150}"; fi
rpc buscar '{"q": "hemeroteca"}' | grep -qi 'hemeroteca' && ok "buscar «hemeroteca»" || mal "buscar no encuentra la Hemeroteca"
rpc rect3_cercanos '{"p_lon": -63.1831, "p_lat": -17.7830, "p_radio_m": 30}' | grep -q '"codigo"' && ok "rect3_cercanos (30 m del museo)" || mal "rect3_cercanos no responde"
rpc rect3_dentro_de '{"p_codigo": "MUSEO-MH"}' | grep -q '"codigo"' && ok "rect3_dentro_de (casona)" || mal "rect3_dentro_de no responde"
C=$(estado -X POST "$URL/rest/rpc/ruta" -H 'Content-Type: application/json' \
      -d '{"o_lon": -63.1825, "o_lat": -17.7827, "d_lon": -63.1831, "d_lat": -17.7829}')
[ "$C" = 200 ] && ok "ruta (pgRouting)" || mal "ruta respondió $C"

# ---- nadie de afuera puede escribir
for metodo in POST PATCH DELETE; do
  C=$(estado -X "$metodo" "$URL/rest/ambiente?codigo=eq.PRUEBA" -H 'Content-Type: application/json' -d '{"nombre": "x"}')
  case "$C" in 401|403|405) ok "$metodo rechazado ($C)" ;; *) mal "$metodo respondió $C: ¡se puede escribir!" ;; esac
done

if [ "$FALLAS" -gt 0 ]; then echo "== $FALLAS prueba(s) fallaron"; exit 1; fi
echo "== Todas las pruebas pasaron"
