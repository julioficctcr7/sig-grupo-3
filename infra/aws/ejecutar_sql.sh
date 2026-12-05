#!/usr/bin/env bash
# =============================================================================
# Ejecuta un archivo SQL en la base del servidor de AWS (por ejemplo, el que exporta la app
# en la pestaña Editar). Va por Systems Manager: no hace falta SSH ni abrir puertos.
#
#   Uso: bash infra/aws/ejecutar_sql.sh cambios.sql
#
# Ojo: desplegar.sh vuelve a cargar db/02_datos_rect3.sql. Para que los cambios no se pierdan,
# exporte también el JSON en la app y ejecute scripts/generar.py --importar (ver README).
# =============================================================================
set -euo pipefail
export MSYS_NO_PATHCONV=1 AWS_PAGER=""
ARCHIVO="${1:?Uso: bash infra/aws/ejecutar_sql.sh archivo.sql}"
[ -f "$ARCHIVO" ] || { echo "No existe $ARCHIVO" >&2; exit 1; }
cd "$(dirname "$0")/../.." 2>/dev/null || true
case "$ARCHIVO" in /*|[A-Za-z]:*) ;; *) ARCHIVO="$OLDPWD/$ARCHIVO" ;; esac

PILA="${PILA:-sig-grupo-3}"
REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-us-east-1}}"
export AWS_REGION="$REGION" AWS_DEFAULT_REGION="$REGION"
if ! command -v aws >/dev/null 2>&1; then
  for d in "/c/Program Files/Amazon/AWSCLIV2" "/mnt/c/Program Files/Amazon/AWSCLIV2"; do
    [ -x "$d/aws.exe" ] && PATH="$PATH:$d" && break
  done
fi
q() { aws "$@" --output text | tr -d '\r'; }
salida() { q cloudformation describe-stacks --stack-name "$PILA" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue"; }

BUCKET=$(salida Bucket); SERVIDOR=$(salida ServidorId)
NOMBRE="sql-$(date -u +%Y%m%dT%H%M%S).sql"
mkdir -p infra/aws/.salida
sed 's/\r$//' "$ARCHIVO" > "infra/aws/.salida/$NOMBRE"
aws s3 cp "infra/aws/.salida/$NOMBRE" "s3://$BUCKET/servidor/sql/$NOMBRE" --only-show-errors

cat > infra/aws/.salida/comando-sql.json <<EOF
{"commands": [
  "set -eo pipefail",
  "export AWS_DEFAULT_REGION=$REGION",
  "aws s3 cp s3://$BUCKET/servidor/sql/$NOMBRE - | docker exec -i sig-db psql -v ON_ERROR_STOP=1 -X -U postgres -d sig",
  "echo \"notify pgrst, 'reload schema';\" | docker exec -i sig-db psql -q -X -U postgres -d sig"
]}
EOF
CMD=$(q ssm send-command --instance-ids "$SERVIDOR" --document-name AWS-RunShellScript \
        --comment "SQL $NOMBRE" --parameters file://infra/aws/.salida/comando-sql.json --query Command.CommandId)
while :; do
  sleep 3
  ESTADO=$(q ssm get-command-invocation --command-id "$CMD" --instance-id "$SERVIDOR" --query Status 2>/dev/null || echo Pending)
  case "$ESTADO" in Pending|InProgress|Delayed) ;; *) break;; esac
done
q ssm get-command-invocation --command-id "$CMD" --instance-id "$SERVIDOR" --query StandardOutputContent
q ssm get-command-invocation --command-id "$CMD" --instance-id "$SERVIDOR" --query StandardErrorContent >&2
[ "$ESTADO" = "Success" ] && echo "SQL ejecutado. Recargue la app." || { echo "Falló ($ESTADO)" >&2; exit 1; }
