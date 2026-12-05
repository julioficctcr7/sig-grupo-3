#!/usr/bin/env bash
# =============================================================================
# Despliega (o actualiza) el SIG del grupo 3 en AWS:
#   1. crea o actualiza la pila de CloudFormation (infra/aws/plantilla.yaml);
#   2. instala o actualiza la base y la API en el servidor (SSM, sin SSH);
#   3. sube la página web al bucket y limpia la caché de CloudFront;
#   4. prueba que la página y la API respondan.
# Se puede ejecutar las veces que haga falta (por ejemplo, después de cambiar los datos).
#
#   Requisitos: AWS CLI v2 con sesión iniciada (aws login), bash y curl (Git Bash en Windows).
#   Uso:        bash infra/aws/desplegar.sh
#   Variables:  PILA (sig-grupo-3), AWS_REGION (us-east-1), TIPO_INSTANCIA (t3.micro)
# =============================================================================
set -euo pipefail
export MSYS_NO_PATHCONV=1 AWS_PAGER=""          # Git Bash: no tocar rutas como /rest/* o /aws/...
cd "$(dirname "$0")/../.."                        # raíz del proyecto

PILA="${PILA:-sig-grupo-3}"
REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-us-east-1}}"
export AWS_REGION="$REGION" AWS_DEFAULT_REGION="$REGION"
TIPO="${TIPO_INSTANCIA:-t3.micro}"
SALIDA=infra/aws/.salida                          # archivos temporales (no se suben a git)

if ! command -v aws >/dev/null 2>&1; then
  for d in "/c/Program Files/Amazon/AWSCLIV2" "/mnt/c/Program Files/Amazon/AWSCLIV2"; do
    [ -x "$d/aws.exe" ] && PATH="$PATH:$d" && break
  done
fi
command -v aws >/dev/null 2>&1 || { echo "Falta AWS CLI v2: https://aws.amazon.com/cli/" >&2; exit 1; }

# aws con salida de texto y sin \r (Windows)
q() { aws "$@" --output text | tr -d '\r'; }
paso() { printf '\n== %s\n' "$*"; }
salida() { q cloudformation describe-stacks --stack-name "$PILA" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue"; }

paso "Cuenta y región"
CUENTA=$(q sts get-caller-identity --query Account) || { echo "Inicie sesión primero: aws login" >&2; exit 1; }
echo "Cuenta $CUENTA, región $REGION, pila $PILA"

paso "Red y parámetros"
EXISTE=$(q cloudformation describe-stacks --stack-name "$PILA" --query 'Stacks[0].StackStatus' 2>/dev/null || true)
if [ -n "$EXISTE" ] && [ "$EXISTE" != "None" ]; then
  # Mantener la misma VPC y subred: cambiarlas reemplazaría el servidor.
  VPC=$(q cloudformation describe-stacks --stack-name "$PILA" --query "Stacks[0].Parameters[?ParameterKey=='Vpc'].ParameterValue")
  SUBRED=$(q cloudformation describe-stacks --stack-name "$PILA" --query "Stacks[0].Parameters[?ParameterKey=='Subred'].ParameterValue")
else
  VPC=$(q ec2 describe-vpcs --filters Name=is-default,Values=true --query 'Vpcs[0].VpcId')
  if [ -z "$VPC" ] || [ "$VPC" = "None" ]; then
    echo "La cuenta no tiene VPC por defecto en $REGION. Créela con: aws ec2 create-default-vpc" >&2; exit 1
  fi
  ZONAS=$(q ec2 describe-instance-type-offerings --location-type availability-zone \
          --filters "Name=instance-type,Values=$TIPO" --query 'InstanceTypeOfferings[].Location')
  SUBRED=""
  while read -r zona sub; do
    case " $(echo $ZONAS) " in *" $zona "*) SUBRED=$sub; break ;; esac
  done < <(q ec2 describe-subnets --filters "Name=vpc-id,Values=$VPC" Name=default-for-az,Values=true \
             --query 'sort_by(Subnets,&AvailabilityZone)[].[AvailabilityZone,SubnetId]')
  [ -n "$SUBRED" ] || { echo "No hay subred por defecto con $TIPO disponible" >&2; exit 1; }
fi
PL=$(q ec2 describe-managed-prefix-lists \
       --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing \
       --query 'PrefixLists[0].PrefixListId')
echo "VPC $VPC, subred $SUBRED, prefijos de CloudFront $PL"

paso "Pila de CloudFormation (la primera vez tarda 5-15 minutos por CloudFront)"
aws cloudformation deploy --stack-name "$PILA" --template-file infra/aws/plantilla.yaml \
  --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset \
  --parameter-overrides "Vpc=$VPC" "Subred=$SUBRED" "PrefijoCloudFront=$PL" "TipoInstancia=$TIPO" \
  --tags Proyecto=sig-grupo-3 Materia=INF442-SA
BUCKET=$(salida Bucket); SERVIDOR=$(salida ServidorId); DIST=$(salida DistribucionId); URL=$(salida Url)
echo "Bucket $BUCKET, servidor $SERVIDOR, distribución $DIST"

paso "Archivos de instalación del servidor"
rm -rf "$SALIDA"; mkdir -p "$SALIDA/servidor"
for f in infra/aws/servidor/* db/01_modelo_comun.sql db/02_datos_rect3.sql db/03_consultas_rect3.sql; do
  sed 's/\r$//' "$f" > "$SALIDA/servidor/$(basename "$f")"     # finales de línea de Linux
done
aws s3 sync "$SALIDA/servidor/" "s3://$BUCKET/servidor/" --delete --only-show-errors

paso "Esperando a que el servidor se conecte a Systems Manager"
for i in $(seq 1 60); do
  ESTADO=$(q ssm describe-instance-information --filters "Key=InstanceIds,Values=$SERVIDOR" \
             --query 'InstanceInformationList[0].PingStatus')
  [ "$ESTADO" = "Online" ] && break
  [ "$i" = 60 ] && { echo "El servidor no aparece en SSM después de 10 minutos" >&2; exit 1; }
  sleep 10
done
echo "Servidor en línea"

paso "Instalando la base y la API en el servidor"
cat > "$SALIDA/comando.json" <<EOF
{
  "commands": [
    "set -e",
    "cloud-init status --wait >/dev/null || true",
    "export AWS_DEFAULT_REGION=$REGION",
    "mkdir -p /opt/sig",
    "aws s3 sync s3://$BUCKET/servidor/ /opt/sig/ --delete --only-show-errors",
    "bash /opt/sig/instalar.sh $BUCKET $REGION"
  ],
  "executionTimeout": ["1800"]
}
EOF
CMD=$(q ssm send-command --instance-ids "$SERVIDOR" --document-name AWS-RunShellScript \
        --comment "Instalar SIG grupo 3" --parameters "file://$SALIDA/comando.json" \
        --query Command.CommandId)
while :; do
  sleep 10
  ESTADO=$(q ssm get-command-invocation --command-id "$CMD" --instance-id "$SERVIDOR" --query Status 2>/dev/null || echo Pending)
  case "$ESTADO" in Pending|InProgress|Delayed) printf '.';; *) echo; break;; esac
done
q ssm get-command-invocation --command-id "$CMD" --instance-id "$SERVIDOR" --query StandardOutputContent
if [ "$ESTADO" != "Success" ]; then
  q ssm get-command-invocation --command-id "$CMD" --instance-id "$SERVIDOR" --query StandardErrorContent >&2
  echo "La instalación terminó con estado $ESTADO" >&2; exit 1
fi

paso "Página web"
cat > "$SALIDA/config.js" <<'EOF'
/* Configuración en AWS: la API está en el mismo dominio (CloudFront la envía al servidor). */
window.CONFIG = {
  REST_URL: '/rest',            // PostgREST sobre PostgreSQL/PostGIS en EC2
  NOMBRE_BASE: 'PostgreSQL en AWS',
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  GRUPO: 3,
};
EOF
S3W="s3://$BUCKET/web"
# Tipos de contenido explícitos (Windows no siempre los conoce) y caché según el archivo.
subir() { aws s3 sync web/ "$S3W/" --exclude '*' --include "*.$1" --exclude js/config.js \
            --content-type "$2" --cache-control "$3" --delete --only-show-errors; }
subir avif image/avif                         'public, max-age=86400'
subir png  image/png                          'public, max-age=86400'
subir css  'text/css; charset=utf-8'          'public, max-age=3600'
subir js   'text/javascript; charset=utf-8'   'public, max-age=3600'
subir html 'text/html; charset=utf-8'         'no-cache'
aws s3 sync web/ "$S3W/" --exclude js/config.js --delete --only-show-errors   # resto y borrados
aws s3 cp "$SALIDA/config.js" "$S3W/js/config.js" --content-type 'text/javascript; charset=utf-8' \
  --cache-control no-cache --only-show-errors
INV=$(q cloudfront create-invalidation --distribution-id "$DIST" --paths '/*' --query Invalidation.Id)
aws cloudfront wait invalidation-completed --distribution-id "$DIST" --id "$INV"

paso "Prueba"
curl -sf -o /dev/null "$URL/" && echo "Página: OK"
curl -sf -X POST "$URL/rest/rpc/rect3_capas" -H 'Content-Type: application/json' -d '{"p_grupo": 3}' \
  | head -c 120; echo
printf '\nListo: %s\n' "$URL"
