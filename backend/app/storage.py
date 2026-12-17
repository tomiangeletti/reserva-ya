"""Almacenamiento de archivos subidos (por ahora, los logos de los clubes).

Dos implementaciones con la misma interfaz:

- local: guarda en disco (MEDIA_DIR). Para desarrollo y docker compose.
- s3: cualquier servicio compatible con S3. En producción uso Cloudflare R2
  con un bucket privado; los archivos los sirve el backend en /api/media/.

En producción el disco del contenedor se borra en cada deploy, así que ahí
solo se acepta "s3": con "local" las subidas responden 503.
"""

from functools import lru_cache
import mimetypes
from pathlib import Path
from typing import Protocol

from .config import settings

# Los nombres de archivo llevan un token único: el contenido de una clave no
# cambia nunca y se puede cachear para siempre.
CACHE_CONTROL = "public, max-age=31536000, immutable"


class AlmacenamientoNoConfigurado(Exception):
    pass


class Almacenamiento(Protocol):
    def guardar(self, clave: str, datos: bytes, content_type: str) -> None: ...

    def leer(self, clave: str) -> tuple[bytes, str] | None: ...

    def borrar(self, clave: str) -> None: ...


class AlmacenamientoLocal:
    def __init__(self, directorio: str) -> None:
        self.base = Path(directorio).resolve()

    def _ruta(self, clave: str) -> Path:
        ruta = (self.base / clave).resolve()
        if not ruta.is_relative_to(self.base):
            raise ValueError("Clave de archivo inválida")
        return ruta

    def guardar(self, clave: str, datos: bytes, content_type: str) -> None:
        ruta = self._ruta(clave)
        ruta.parent.mkdir(parents=True, exist_ok=True)
        ruta.write_bytes(datos)

    def leer(self, clave: str) -> tuple[bytes, str] | None:
        ruta = self._ruta(clave)
        if not ruta.is_file():
            return None
        tipo = mimetypes.guess_type(ruta.name)[0] or "application/octet-stream"
        return ruta.read_bytes(), tipo

    def borrar(self, clave: str) -> None:
        self._ruta(clave).unlink(missing_ok=True)


class AlmacenamientoS3:
    def __init__(self) -> None:
        import boto3
        from botocore.config import Config

        self.bucket = settings.s3_bucket
        self.cliente = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint_url or None,
            aws_access_key_id=settings.s3_access_key_id,
            aws_secret_access_key=settings.s3_secret_access_key,
            region_name=settings.s3_region,
            config=Config(
                signature_version="s3v4",
                retries={"max_attempts": 3, "mode": "standard"},
                # R2 no necesita los checksums extra de las versiones nuevas.
                request_checksum_calculation="when_required",
                response_checksum_validation="when_required",
            ),
        )

    def guardar(self, clave: str, datos: bytes, content_type: str) -> None:
        self.cliente.put_object(
            Bucket=self.bucket,
            Key=clave,
            Body=datos,
            ContentType=content_type,
            CacheControl=CACHE_CONTROL,
        )

    def leer(self, clave: str) -> tuple[bytes, str] | None:
        from botocore.exceptions import ClientError

        try:
            obj = self.cliente.get_object(Bucket=self.bucket, Key=clave)
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") in ("NoSuchKey", "404"):
                return None
            raise
        return obj["Body"].read(), obj.get("ContentType") or "application/octet-stream"

    def borrar(self, clave: str) -> None:
        self.cliente.delete_object(Bucket=self.bucket, Key=clave)


@lru_cache
def get_almacenamiento() -> Almacenamiento:
    if settings.storage_backend == "s3":
        faltan = [
            nombre
            for nombre, valor in (
                ("S3_BUCKET", settings.s3_bucket),
                ("S3_ACCESS_KEY_ID", settings.s3_access_key_id),
                ("S3_SECRET_ACCESS_KEY", settings.s3_secret_access_key),
            )
            if not valor
        ]
        if faltan:
            raise AlmacenamientoNoConfigurado(f"Faltan variables: {', '.join(faltan)}")
        return AlmacenamientoS3()
    if settings.environment == "production":
        raise AlmacenamientoNoConfigurado(
            "En producción los archivos van a R2: configurá STORAGE_BACKEND=s3."
        )
    return AlmacenamientoLocal(settings.media_dir)
