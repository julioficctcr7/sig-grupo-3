#!/usr/bin/env bash
# =============================================================================
# Crea (una sola vez) el acceso de GitHub Actions a AWS para el despliegue automático
# (infra/aws/github.yaml: OIDC, sin claves guardadas en GitHub) y muestra el ARN del rol
# que hay que guardar en GitHub como secreto AWS_ROLE_ARN.
#
#   Uso:  bash infra/aws/github.sh          (con sesión iniciada: aws login)
#   Variables: REPOSITORIO (julioficctcr7/sig-grupo-3), PILA (sig-grupo-3)
# =============================================================================
set -euo pipefail
export MSYS_NO_PATHCONV=1 AWS_PAGER=""
cd "$(dirname "$0")/../.."
REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-us-east-1}}"
export AWS_REGION="$REGION" AWS_DEFAULT_REGION="$REGION"
PILA="${PILA:-sig-grupo-3}"
REPOSITORIO="${REPOSITORIO:-julioficctcr7/sig-grupo-3}"
if ! command -v aws >/dev/null 2>&1; then
  for d in "/c/Program Files/Amazon/AWSCLIV2" "/mnt/c/Program Files/Amazon/AWSCLIV2"; do
    [ -x "$d/aws.exe" ] && PATH="$PATH:$d" && break
  done
fi
q() { aws "$@" --output text | tr -d '\r'; }

# Si la cuenta ya tiene el proveedor de GitHub (de otro proyecto), se reutiliza.
PROV=$(q iam list-open-id-connect-providers --query \
  "OpenIDConnectProviderList[?ends_with(Arn, 'oidc-provider/token.actions.githubusercontent.com')].Arn | [0]")
[ "$PROV" = "None" ] && PROV=""
EXISTE=$(q cloudformation describe-stacks --stack-name "$PILA-github" --query 'Stacks[0].StackStatus' 2>/dev/null || true)
if [ -n "$EXISTE" ] && [ "$EXISTE" != "None" ]; then
  # La pila ya creó su proveedor: mantenerlo.
  PROV=$(q cloudformation describe-stacks --stack-name "$PILA-github" \
           --query "Stacks[0].Parameters[?ParameterKey=='ProveedorExistente'].ParameterValue")
  [ "$PROV" = "None" ] && PROV=""
fi

# Números del dueño y del repositorio (GitHub los pone en el token; no cambian con un renombre).
INFO=$(curl -s "https://api.github.com/repos/$REPOSITORIO")
ID_REPO=$(echo "$INFO" | tr -d '\r\n ' | grep -o '"id":[0-9]*' | head -1 | cut -d: -f2)
ID_DUENIO=$(echo "$INFO" | tr -d '\r\n ' | grep -o '"owner":{[^}]*' | grep -o '"id":[0-9]*' | head -1 | cut -d: -f2)
[ -n "$ID_REPO" ] && [ -n "$ID_DUENIO" ] || { echo "No se pudo leer $REPOSITORIO en api.github.com" >&2; exit 1; }
echo "Repositorio $REPOSITORIO (dueño $ID_DUENIO, repositorio $ID_REPO)"

aws cloudformation deploy --stack-name "$PILA-github" --template-file infra/aws/github.yaml \
  --capabilities CAPABILITY_NAMED_IAM --no-fail-on-empty-changeset \
  --parameter-overrides "Repositorio=$REPOSITORIO" "Pila=$PILA" "ProveedorExistente=$PROV" \
                        "IdDuenio=$ID_DUENIO" "IdRepositorio=$ID_REPO" \
  --tags Proyecto=sig-grupo-3 Materia=INF442-SA

ROL=$(q cloudformation describe-stacks --stack-name "$PILA-github" --query "Stacks[0].Outputs[?OutputKey=='RolGitHub'].OutputValue")
cat <<EOF

Listo. Falta un paso en GitHub (una sola vez):
  https://github.com/$REPOSITORIO/settings/secrets/actions → New repository secret
    Name:   AWS_ROLE_ARN
    Secret: $ROL
Después, cada cambio que llegue a main se prueba y se despliega solo (pestaña Actions).
EOF
