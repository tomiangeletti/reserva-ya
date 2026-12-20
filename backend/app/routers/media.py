"""Sirve los archivos subidos (logos y fotos) desde el almacenamiento.

El bucket de R2 es privado: los archivos pasan por acá. No depende del club del
subdominio, así el panel interno también puede mostrarlos. Solo se aceptan
claves con la forma exacta que generan logos.clave_nueva() y fotos.clave_nueva().
"""

import logging
import re

from fastapi import APIRouter, HTTPException, Response, status

from ..storage import CACHE_CONTROL, AlmacenamientoNoConfigurado, get_almacenamiento

router = APIRouter(prefix="/media", tags=["media"])
logger = logging.getLogger(__name__)

CLAVE_VALIDA = re.compile(r"clubs/[0-9a-f-]{36}/(?:logo|foto)-[0-9a-f]{16}\.webp")


def _no_encontrado() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, detail="Archivo no encontrado")


@router.get("/{clave:path}", include_in_schema=False)
def servir_archivo(clave: str):
    if not CLAVE_VALIDA.fullmatch(clave):
        raise _no_encontrado()
    try:
        archivo = get_almacenamiento().leer(clave)
    except AlmacenamientoNoConfigurado:
        raise _no_encontrado()
    except Exception:
        logger.exception("No se pudo leer %s del almacenamiento", clave)
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="Archivo no disponible")
    if archivo is None:
        raise _no_encontrado()
    datos, tipo = archivo
    return Response(
        content=datos,
        media_type=tipo,
        headers={"Cache-Control": CACHE_CONTROL, "X-Content-Type-Options": "nosniff"},
    )
