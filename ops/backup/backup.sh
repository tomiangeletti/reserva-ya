#!/bin/sh
# Hace un pg_dump de la base y lo sube a R2. Pensado para correr como cron
# (una vez y termina). Variables:
#   DATABASE_URL           URL de Postgres (acepta postgres://, postgresql:// o +psycopg)
#   R2_ENDPOINT            https://<account_id>.r2.cloudflarestorage.com
#   R2_BUCKET              bucket de destino
#   AWS_ACCESS_KEY_ID      access key del token de R2
#   AWS_SECRET_ACCESS_KEY  secret del token de R2
#   R2_PREFIX              carpeta dentro del bucket (opcional, por defecto "postgres")
#   BACKUP_SCHEMA          solo ese esquema (opcional; en Supabase: "public",
#                          porque el resto son esquemas internos de Supabase)
#   BACKUP_DRY_RUN=1       genera el dump y no lo sube (para probar)
# La retención (borrar backups viejos) se configura con una regla de ciclo
# de vida en el bucket de R2, no acá.
set -eu

: "${DATABASE_URL:?Falta DATABASE_URL}"

# pg_dump no entiende el "+psycopg" de SQLAlchemy.
URL=$(printf '%s' "$DATABASE_URL" | sed -E 's#^postgres(ql)?(\+[a-z0-9]+)?://#postgresql://#')
FECHA=$(date -u +%Y-%m-%d_%H%M)
NOMBRE="reservasya_${FECHA}.dump"
ARCHIVO="/tmp/${NOMBRE}"

echo "Generando ${NOMBRE}..."
if [ -n "${BACKUP_SCHEMA:-}" ]; then
  pg_dump --format=custom --no-owner --no-acl --schema="$BACKUP_SCHEMA" --dbname="$URL" --file="$ARCHIVO"
else
  pg_dump --format=custom --no-owner --no-acl --dbname="$URL" --file="$ARCHIVO"
fi
echo "Dump listo: $(du -h "$ARCHIVO" | cut -f1)"

if [ "${BACKUP_DRY_RUN:-0}" = "1" ]; then
  echo "BACKUP_DRY_RUN=1: no se sube."
  exit 0
fi

: "${R2_ENDPOINT:?Falta R2_ENDPOINT}"
: "${R2_BUCKET:?Falta R2_BUCKET}"
: "${AWS_ACCESS_KEY_ID:?Falta AWS_ACCESS_KEY_ID}"
: "${AWS_SECRET_ACCESS_KEY:?Falta AWS_SECRET_ACCESS_KEY}"

DESTINO="s3://${R2_BUCKET}/${R2_PREFIX:-postgres}/${NOMBRE}"
aws s3 cp "$ARCHIVO" "$DESTINO" --endpoint-url "$R2_ENDPOINT" --only-show-errors
rm -f "$ARCHIVO"
echo "Subido a ${DESTINO}"
