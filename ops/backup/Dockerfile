# Backup de Postgres a Cloudflare R2 (o cualquier S3).
# pg_dump tiene que ser de la misma versión mayor que el servidor o más nueva:
# si Railway pasa a Postgres 18, cambiar PG_MAJOR.
ARG PG_MAJOR=17
FROM postgres:${PG_MAJOR}-alpine

RUN apk add --no-cache aws-cli

COPY backup.sh /usr/local/bin/backup.sh
RUN chmod +x /usr/local/bin/backup.sh

# R2 no necesita los checksums extra que agregan las versiones nuevas de aws-cli.
ENV AWS_REQUEST_CHECKSUM_CALCULATION=when_required \
    AWS_RESPONSE_CHECKSUM_VALIDATION=when_required \
    AWS_DEFAULT_REGION=auto

ENTRYPOINT []
CMD ["/usr/local/bin/backup.sh"]
