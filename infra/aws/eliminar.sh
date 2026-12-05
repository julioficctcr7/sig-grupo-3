#!/usr/bin/env bash
# =============================================================================
# Borra TODO lo que creó desplegar.sh (servidor, base, sitio, CloudFront, copias) para que
# AWS deje de cobrar. Antes descarga los respaldos de la base a ./respaldos-aws/.
# No se puede deshacer: pide escribir el nombre de la pila para confirmar.
#
#   Uso: bash infra/aws/eliminar.sh
# =============================================================================
set -euo pipefail
export MSYS_NO_PATHCONV=1 AWS_PAGER=""
cd "$(dirname "$0")/../.."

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

BUCKET=$(salida Bucket); POLITICA=$(salida PoliticaCopias)
echo "Se borrará la pila «$PILA» de la cuenta $(q sts get-caller-identity --query Account) ($REGION):"
echo "  servidor, base de datos, API, sitio web, CloudFront, bucket $BUCKET, las copias del disco"
echo "  y el acceso de GitHub Actions (pila $PILA-github), para que un push no vuelva a crear todo."
read -r -p "Escriba el nombre de la pila para confirmar: " RESPUESTA
[ "$RESPUESTA" = "$PILA" ] || { echo "Cancelado."; exit 1; }

echo "== Descargando los respaldos de la base a ./respaldos-aws/"
aws s3 cp "s3://$BUCKET/respaldos/" respaldos-aws/ --recursive --only-show-errors || true

echo "== Vaciando el bucket"
aws s3 rm "s3://$BUCKET" --recursive --only-show-errors

echo "== Borrando la pila (CloudFront tarda unos minutos)"
aws cloudformation delete-stack --stack-name "$PILA"
aws cloudformation wait stack-delete-complete --stack-name "$PILA"

# Las instantáneas que hizo Data Lifecycle Manager no se borran con la pila.
if [ -n "$POLITICA" ] && [ "$POLITICA" != "None" ]; then
  echo "== Borrando las instantáneas del disco"
  for s in $(q ec2 describe-snapshots --owner-ids self \
               --filters "Name=tag:aws:dlm:lifecycle-policy-id,Values=$POLITICA" --query 'Snapshots[].SnapshotId'); do
    aws ec2 delete-snapshot --snapshot-id "$s" && echo "   $s"
  done
fi
# Al final (la pila de la app puede usar su rol de CloudFormation para borrarse).
if aws cloudformation describe-stacks --stack-name "$PILA-github" >/dev/null 2>&1; then
  echo "== Borrando el acceso de GitHub Actions ($PILA-github)"
  aws cloudformation delete-stack --stack-name "$PILA-github"
  aws cloudformation wait stack-delete-complete --stack-name "$PILA-github"
fi
echo "Listo: no queda nada de la pila $PILA."
