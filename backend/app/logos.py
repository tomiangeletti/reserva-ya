"""Logos de los clubes: validación, procesamiento y URL pública.

Nunca guardo el archivo tal como llega: lo abro con Pillow (si no es una
imagen válida, se rechaza), recorto el margen transparente, lo achico a
512 px como máximo y lo vuelvo a codificar como WebP. Así no queda metadata
(EXIF, GPS) ni contenido raro, y todos los logos pesan poco.
"""

from io import BytesIO
import secrets
from uuid import UUID

from PIL import Image, ImageOps, UnidentifiedImageError

TAMANIO_MAXIMO = 2 * 1024 * 1024  # 2 MB
LADO_MAXIMO = 512
LADO_MINIMO = 32
PIXELES_MAXIMOS = 40_000_000
FORMATOS_ACEPTADOS = {"PNG", "JPEG", "WEBP", "GIF"}

# Pillow corta con DecompressionBombError imágenes absurdamente grandes.
Image.MAX_IMAGE_PIXELS = PIXELES_MAXIMOS


class LogoInvalido(ValueError):
    pass


def procesar_logo(datos: bytes) -> bytes:
    """Devuelve el logo listo para guardar (WebP) o levanta LogoInvalido."""
    if not datos:
        raise LogoInvalido("El archivo está vacío.")
    if len(datos) > TAMANIO_MAXIMO:
        raise LogoInvalido("El logo puede pesar hasta 2 MB.")

    try:
        with Image.open(BytesIO(datos)) as original:
            if original.format not in FORMATOS_ACEPTADOS:
                raise LogoInvalido("Formato no admitido. Subí un PNG, JPG o WebP.")
            if original.width * original.height > PIXELES_MAXIMOS:
                raise LogoInvalido("La imagen es demasiado grande.")
            original.load()
            imagen = ImageOps.exif_transpose(original).convert("RGBA")
    except LogoInvalido:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError):
        raise LogoInvalido("El archivo no es una imagen válida. Subí un PNG, JPG o WebP.")

    # Recorta el margen transparente para que el logo ocupe todo su lugar.
    caja = imagen.getchannel("A").getbbox()
    if caja is None:
        raise LogoInvalido("La imagen es completamente transparente.")
    imagen = imagen.crop(caja)

    if min(imagen.size) < LADO_MINIMO:
        raise LogoInvalido(f"El logo es muy chico: tiene que medir al menos {LADO_MINIMO} px.")

    imagen.thumbnail((LADO_MAXIMO, LADO_MAXIMO), Image.Resampling.LANCZOS)
    salida = BytesIO()
    imagen.save(salida, "WEBP", quality=90, method=4)
    return salida.getvalue()


def clave_nueva(club_id: UUID) -> str:
    return f"clubs/{club_id}/logo-{secrets.token_hex(8)}.webp"


def url_logo(clave: str | None) -> str | None:
    """URL relativa: funciona igual en el subdominio de cada club y en el panel."""
    return f"/api/media/{clave}" if clave else None
