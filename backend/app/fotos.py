"""Fotos de los clubes: validación, procesamiento y URL pública.

Mismo criterio que los logos (ver logos.py): nunca guardo el archivo tal como
llega. Lo abro con Pillow, lo enderezo según el EXIF, lo achico a 1600 px como
máximo y lo vuelvo a codificar como WebP, así no queda metadata (GPS, cámara)
y todas las fotos pesan poco.
"""

from io import BytesIO
import secrets
from uuid import UUID

from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from .logos import PIXELES_MAXIMOS  # también fija Image.MAX_IMAGE_PIXELS
from .models import FotoClub

# Tope de fotos por club. La base lo garantiza con ck_fotos_club_orden (orden < 5):
# si cambia, hace falta una migración.
MAXIMO_FOTOS = 5
TAMANIO_MAXIMO = 10 * 1024 * 1024  # 10 MB: una foto de celular en alta calidad pesa de 3 a 7 MB
LADO_MAXIMO = 1600
LADO_MINIMO = 200
# MPO es el JPG que guardan algunos celulares en modo retrato (varias imágenes en un
# archivo); Pillow usa la primera.
FORMATOS_ACEPTADOS = {"PNG", "JPEG", "MPO", "WEBP"}


class FotoInvalida(ValueError):
    pass


def procesar_foto(datos: bytes) -> bytes:
    """Devuelve la foto lista para guardar (WebP) o levanta FotoInvalida."""
    if not datos:
        raise FotoInvalida("El archivo está vacío.")
    if len(datos) > TAMANIO_MAXIMO:
        raise FotoInvalida("Cada foto puede pesar hasta 10 MB.")

    try:
        with Image.open(BytesIO(datos)) as original:
            if original.format not in FORMATOS_ACEPTADOS:
                raise FotoInvalida("Formato no admitido. Subí un JPG, PNG o WebP.")
            if original.width * original.height > PIXELES_MAXIMOS:
                raise FotoInvalida("La imagen es demasiado grande.")
            original.load()
            imagen = ImageOps.exif_transpose(original).convert("RGB")
    except FotoInvalida:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError):
        raise FotoInvalida("El archivo no es una imagen válida. Subí un JPG, PNG o WebP.")

    if min(imagen.size) < LADO_MINIMO:
        raise FotoInvalida(f"La foto es muy chica: tiene que medir al menos {LADO_MINIMO} px.")

    imagen.thumbnail((LADO_MAXIMO, LADO_MAXIMO), Image.Resampling.LANCZOS)
    salida = BytesIO()
    imagen.save(salida, "WEBP", quality=82, method=4)
    return salida.getvalue()


def clave_nueva(club_id: UUID) -> str:
    return f"clubs/{club_id}/foto-{secrets.token_hex(8)}.webp"


def url_foto(clave: str) -> str:
    """URL relativa, servida por routers/media.py como los logos."""
    return f"/api/media/{clave}"


def fotos_del_club(db: Session, club_id: UUID) -> list[FotoClub]:
    """Fotos del club en orden (la primera es la portada)."""
    return list(
        db.scalars(
            select(FotoClub)
            .where(FotoClub.club_id == club_id)
            .order_by(FotoClub.orden, FotoClub.created_at)
        )
    )
