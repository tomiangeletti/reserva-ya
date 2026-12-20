"""Fotos del club (hasta 5) que se muestran en /reservar.

Se suben de a una, como el logo: el backend las procesa (ver fotos.py), las
guarda en el almacenamiento (R2 en producción) y anota la clave en fotos_club.
La lista pública sale en GET /api/config (campo `fotos`).

Para no pasar de 5 cuando llegan dos subidas a la vez, cada operación que
cambia las fotos bloquea la fila del club (SELECT ... FOR UPDATE) antes de
contar. Además la base lo garantiza: `orden` va de 0 a 4 y es único por club.
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..fotos import (
    MAXIMO_FOTOS,
    TAMANIO_MAXIMO,
    FotoInvalida,
    clave_nueva,
    fotos_del_club,
    procesar_foto,
    url_foto,
)
from ..models import Club, FotoClub
from ..schemas import FotoClubOut, FotosClubOrden
from ..tenant import AdminTenant, get_current_admin_tenant
from .config import _almacenamiento

router = APIRouter(prefix="/config/fotos", tags=["config"])
logger = logging.getLogger(__name__)

MENSAJE_TOPE = f"Ya tenés {MAXIMO_FOTOS} fotos. Borrá una para subir otra."


def _lista(db: Session, club_id: UUID) -> list[FotoClubOut]:
    return [
        FotoClubOut(id=foto.id, url=url_foto(foto.clave), orden=foto.orden)
        for foto in fotos_del_club(db, club_id)
    ]


def _bloquear_club(db: Session, club_id: UUID) -> None:
    """Serializa los cambios de fotos de un mismo club hasta el commit."""
    db.execute(select(Club.id).where(Club.id == club_id).with_for_update())


def _cantidad(db: Session, club_id: UUID) -> int:
    return db.scalar(
        select(func.count()).select_from(FotoClub).where(FotoClub.club_id == club_id)
    ) or 0


def _borrar_sin_fallar(almacenamiento, clave: str) -> None:
    """Si falla, queda un archivo huérfano en el almacenamiento: no es grave."""
    try:
        almacenamiento.borrar(clave)
    except Exception:
        logger.exception("No se pudo borrar la foto %s del almacenamiento", clave)


@router.get("", response_model=list[FotoClubOut])
def listar_fotos(
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    return _lista(db, tenant.club.id)


@router.post("", response_model=list[FotoClubOut], status_code=status.HTTP_201_CREATED)
def subir_foto(
    archivo: UploadFile = File(...),
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    club_id = tenant.club.id
    # Chequeo rápido para no procesar ni subir nada si ya está lleno.
    if _cantidad(db, club_id) >= MAXIMO_FOTOS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=MENSAJE_TOPE)
    # Cierra la transacción de la lectura: no queda abierta mientras se procesa y sube.
    db.rollback()

    # Lee hasta un byte más del máximo: alcanza para saber si se pasa.
    datos = archivo.file.read(TAMANIO_MAXIMO + 1)
    try:
        foto = procesar_foto(datos)
    except FotoInvalida as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(exc))

    almacenamiento = _almacenamiento()
    clave = clave_nueva(club_id)
    try:
        almacenamiento.guardar(clave, foto, "image/webp")
    except Exception:
        logger.exception("No se pudo guardar una foto del club %s", club_id)
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo guardar la foto. Probá de nuevo en un rato.",
        )

    # El archivo ya está subido: si algo falla de acá en adelante, se borra.
    try:
        _bloquear_club(db, club_id)
        usados = set(
            db.scalars(select(FotoClub.orden).where(FotoClub.club_id == club_id))
        )
        if len(usados) >= MAXIMO_FOTOS:
            db.rollback()
            _borrar_sin_fallar(almacenamiento, clave)
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=MENSAJE_TOPE)
        # Va al final; los órdenes quedan siempre corridos (0, 1, 2...).
        siguiente = max(usados, default=-1) + 1
        if siguiente >= MAXIMO_FOTOS:
            siguiente = min(set(range(MAXIMO_FOTOS)) - usados)
        db.add(FotoClub(club_id=club_id, clave=clave, orden=siguiente))
        db.commit()
    except HTTPException:
        raise
    except IntegrityError:
        db.rollback()
        _borrar_sin_fallar(almacenamiento, clave)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=MENSAJE_TOPE)
    except Exception:
        db.rollback()
        _borrar_sin_fallar(almacenamiento, clave)
        raise

    return _lista(db, club_id)


@router.put("/orden", response_model=list[FotoClubOut])
def reordenar_fotos(
    payload: FotosClubOrden,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    club_id = tenant.club.id
    _bloquear_club(db, club_id)
    fotos = {foto.id: foto for foto in fotos_del_club(db, club_id)}
    # Tienen que venir exactamente las fotos del club, sin repetir ni sumar ajenas.
    if len(payload.ids) != len(fotos) or set(payload.ids) != set(fotos):
        db.rollback()
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="Las fotos cambiaron mientras las ordenabas. Recargá la página y probá de nuevo.",
        )
    for orden, foto_id in enumerate(payload.ids):
        fotos[foto_id].orden = orden
    db.commit()
    return _lista(db, club_id)


@router.delete("/{foto_id}", response_model=list[FotoClubOut])
def borrar_foto(
    foto_id: UUID,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    club_id = tenant.club.id
    # Antes de tocar la base: si no hay almacenamiento, no se borra nada a medias.
    almacenamiento = _almacenamiento()
    _bloquear_club(db, club_id)
    foto = db.scalar(
        select(FotoClub).where(FotoClub.id == foto_id, FotoClub.club_id == club_id)
    )
    if foto is None:
        db.rollback()
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Foto no encontrada")

    clave = foto.clave
    db.delete(foto)
    # Corre las que quedan para que los órdenes sigan siendo 0, 1, 2...
    restantes = [f for f in fotos_del_club(db, club_id) if f.id != foto_id]
    for orden, restante in enumerate(restantes):
        restante.orden = orden
    db.commit()

    _borrar_sin_fallar(almacenamiento, clave)
    return _lista(db, club_id)
