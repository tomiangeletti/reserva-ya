import logging

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..fotos import fotos_del_club, url_foto
from ..logos import TAMANIO_MAXIMO, LogoInvalido, clave_nueva, procesar_logo, url_logo
from ..models import ConfiguracionClub, DiaApertura
from ..schemas import (
    ConfiguracionClubOut,
    ConfiguracionClubUpdate,
    DiasAperturaUpdate,
)
from ..slots import SinConfiguracionError, dias_abiertos, get_configuracion
from ..storage import AlmacenamientoNoConfigurado, get_almacenamiento
from ..tenant import (
    AdminTenant,
    PublicTenant,
    get_current_admin_tenant,
    get_public_tenant,
)

router = APIRouter(prefix="/config", tags=["config"])
logger = logging.getLogger(__name__)

# Precio, seña, horario y duración del turno son de cada cancha
# (ver routers/canchas_admin.py); acá quedan los datos generales del club.


def _config_out(db: Session, config: ConfiguracionClub, club) -> ConfiguracionClubOut:
    out = ConfiguracionClubOut.model_validate(config)
    out.club_nombre = club.nombre
    out.logo_url = url_logo(club.logo_key)
    out.dias_abiertos = dias_abiertos(db, club.id)
    out.fotos = [url_foto(foto.clave) for foto in fotos_del_club(db, club.id)]
    return out


@router.get("", response_model=ConfiguracionClubOut)
def obtener_configuracion(
    db: Session = Depends(get_db),
    tenant: PublicTenant = Depends(get_public_tenant),
):
    try:
        config = get_configuracion(db, tenant.club.id)
    except SinConfiguracionError as exc:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc))
    return _config_out(db, config, tenant.club)


@router.patch("", response_model=ConfiguracionClubOut)
def actualizar_configuracion(
    payload: ConfiguracionClubUpdate,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    config = db.scalar(
        select(ConfiguracionClub).where(
            ConfiguracionClub.club_id == tenant.club.id,
        )
    )
    if config is None:
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="El club no tiene configuración cargada",
        )

    # Un null explícito no borra un campo obligatorio: se ignora.
    for campo, valor in payload.model_dump(exclude_unset=True).items():
        if valor is not None:
            setattr(config, campo, valor)

    db.commit()
    db.refresh(config)
    return _config_out(db, config, tenant.club)


# ---------- Días de apertura ----------


@router.put("/dias-apertura", response_model=ConfiguracionClubOut)
def actualizar_dias_apertura(
    payload: DiasAperturaUpdate,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    """Define qué días de la semana abre el club.

    Solo afecta las reservas nuevas: las reservas y turnos fijos que ya existen
    en un día que pasa a estar cerrado no se cancelan ni se modifican.
    """
    abiertos = set(payload.dias_abiertos)
    if not abiertos:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="El club tiene que abrir al menos un día de la semana.",
        )

    existentes = {
        dia.dia_semana: dia
        for dia in db.scalars(
            select(DiaApertura).where(DiaApertura.club_id == tenant.club.id)
        ).all()
    }
    # Se guarda un registro por cada día de la semana.
    for dia_semana in range(7):
        abierto = dia_semana in abiertos
        dia = existentes.get(dia_semana)
        if dia is None:
            db.add(
                DiaApertura(
                    club_id=tenant.club.id, dia_semana=dia_semana, abierto=abierto
                )
            )
        elif dia.abierto != abierto:
            dia.abierto = abierto
    try:
        db.commit()
    except IntegrityError:
        # Dos guardados al mismo tiempo intentaron crear el mismo día.
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail="Se guardó otro cambio al mismo tiempo. Recargá y probá de nuevo.",
        )
    return _config_out(db, _config_del_club(db, tenant), tenant.club)


# ---------- Logo del club ----------


def _config_del_club(db: Session, tenant: AdminTenant) -> ConfiguracionClub:
    try:
        return get_configuracion(db, tenant.club.id)
    except SinConfiguracionError as exc:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc))


def _almacenamiento():
    try:
        return get_almacenamiento()
    except AlmacenamientoNoConfigurado as exc:
        logger.error("Almacenamiento no configurado: %s", exc)
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La subida de archivos no está disponible en este momento.",
        )


def _borrar_sin_fallar(almacenamiento, clave: str | None) -> None:
    """Borra el logo anterior. Si falla, queda un archivo huérfano: no es grave."""
    if not clave:
        return
    try:
        almacenamiento.borrar(clave)
    except Exception:
        logger.exception("No se pudo borrar el logo anterior %s", clave)


@router.post("/logo", response_model=ConfiguracionClubOut)
def subir_logo(
    archivo: UploadFile = File(...),
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    # Lee hasta un byte más del máximo: alcanza para saber si se pasa.
    datos = archivo.file.read(TAMANIO_MAXIMO + 1)
    try:
        logo = procesar_logo(datos)
    except LogoInvalido as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(exc))

    almacenamiento = _almacenamiento()
    club = tenant.club
    clave = clave_nueva(club.id)
    try:
        almacenamiento.guardar(clave, logo, "image/webp")
    except Exception:
        logger.exception("No se pudo guardar el logo del club %s", club.id)
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo guardar el logo. Probá de nuevo en un rato.",
        )

    anterior = club.logo_key
    club.logo_key = clave
    db.commit()
    _borrar_sin_fallar(almacenamiento, anterior)
    return _config_out(db, _config_del_club(db, tenant), club)


@router.delete("/logo", response_model=ConfiguracionClubOut)
def quitar_logo(
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    club = tenant.club
    anterior = club.logo_key
    if anterior:
        club.logo_key = None
        db.commit()
        _borrar_sin_fallar(_almacenamiento(), anterior)
    return _config_out(db, _config_del_club(db, tenant), club)
