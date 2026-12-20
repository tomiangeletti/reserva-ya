"""Panel interno de la plataforma: gestión de clubes y suscripciones.

Todo lo de acá exige el subdominio del panel y un usuario de plataforma (ver
`plataforma_auth.py`). Cada cambio sobre un club queda registrado en
`plataforma_acciones`.
"""
from datetime import datetime, timedelta, timezone
import logging
import secrets
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import club_service
from ..config import settings
from ..database import get_db
from ..models import (
    AdminUsuario,
    Cancha,
    Club,
    ClubSuscripcion,
    ConfiguracionClub,
    FotoClub,
    PlataformaAccion,
    PlataformaUsuario,
    Reserva,
)
from ..plataforma_auth import get_current_plataforma_usuario, require_plataforma_host
from ..schemas import (
    PlataformaAccionOut,
    PlataformaClubConfig,
    PlataformaClubCrear,
    PlataformaClubCreado,
    PlataformaClubDetalle,
    PlataformaClubEliminar,
    PlataformaClubResumen,
    PlataformaExtenderPrueba,
    PlataformaLoginRequest,
    PlataformaMe,
    PlataformaNotas,
    Token,
)
from ..logos import url_logo
from ..storage import get_almacenamiento
from ..slots import orden_canchas
from ..security import SCOPE_PLATAFORMA, create_access_token, hash_password, verify_password

router = APIRouter(prefix="/plataforma", tags=["plataforma"])

# Hash de una contraseña cualquiera: se verifica contra él cuando el email no
# existe, para que la respuesta tarde lo mismo y no delate qué emails hay.
_HASH_FALSO = hash_password(secrets.token_urlsafe(16))
_LIMITE_ACCIONES = 50
logger = logging.getLogger(__name__)
# Sin caracteres que se confunden al dictarla o copiarla (0/O, 1/l/I, - y _).
_ALFABETO_PASSWORD = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _password_temporal(largo: int = 12) -> str:
    return "".join(secrets.choice(_ALFABETO_PASSWORD) for _ in range(largo))


# ---------- Auth ----------

@router.post("/auth/login", response_model=Token)
def login(
    payload: PlataformaLoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> Token:
    require_plataforma_host(request)
    usuario = db.scalar(
        select(PlataformaUsuario).where(
            PlataformaUsuario.email == payload.email.strip().lower()
        )
    )
    password_ok = verify_password(
        payload.password, usuario.password_hash if usuario else _HASH_FALSO
    )
    if usuario is None or not password_ok or not usuario.activo:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            detail="Email o contraseña incorrectos.",
        )

    usuario.ultimo_login_en = datetime.now(timezone.utc)
    db.commit()
    token = create_access_token(
        str(usuario.id),
        scope=SCOPE_PLATAFORMA,
        expire_minutes=settings.plataforma_jwt_expire_minutes,
    )
    return Token(access_token=token)


@router.get("/auth/me", response_model=PlataformaMe)
def me(usuario: PlataformaUsuario = Depends(get_current_plataforma_usuario)):
    return usuario


# ---------- Helpers ----------

def _estado_efectivo(club: Club, sus: ClubSuscripcion, ahora: datetime) -> str:
    """Estado tal como lo vive el club: si puede usar el sistema o no y por qué."""
    if not club.activo:
        return "INACTIVO"
    if sus.estado == "TRIAL":
        if sus.trial_expira_en is not None and sus.trial_expira_en > ahora:
            return "TRIAL"
        return "VENCIDO"
    if sus.estado == "EXPIRADO":
        return "VENCIDO"
    return sus.estado


def _registrar(
    db: Session,
    usuario: PlataformaUsuario,
    club: Club,
    accion: str,
    detalle: str | None = None,
) -> None:
    db.add(
        PlataformaAccion(
            usuario_id=usuario.id,
            club_id=club.id,
            accion=accion,
            detalle=detalle,
        )
    )


def _conteos(db: Session, desde: datetime) -> tuple[dict, dict]:
    """Canchas activas y reservas creadas desde `desde`, por club."""
    canchas = dict(
        db.execute(
            select(Cancha.club_id, func.count())
            .where(Cancha.activo.is_(True))
            .group_by(Cancha.club_id)
        ).all()
    )
    reservas = dict(
        db.execute(
            select(Reserva.club_id, func.count())
            .where(Reserva.creado_en >= desde)
            .group_by(Reserva.club_id)
        ).all()
    )
    return canchas, reservas


def _resumen(
    club: Club,
    sus: ClubSuscripcion,
    admin: AdminUsuario | None,
    canchas: int,
    reservas_30d: int,
    ahora: datetime,
) -> dict:
    return {
        "id": club.id,
        "nombre": club.nombre,
        "subdominio": club.subdominio,
        "url": settings.club_url(club.subdominio),
        "plan": sus.plan,
        "estado": sus.estado,
        "estado_efectivo": _estado_efectivo(club, sus, ahora),
        "trial_expira_en": sus.trial_expira_en,
        "activada_en": sus.activada_en,
        "creado_en": club.created_at,
        "admin_username": admin.username if admin else None,
        "admin_email": admin.email if admin else None,
        "ultimo_login_en": admin.ultimo_login_en if admin else None,
        "canchas": canchas,
        "reservas_30d": reservas_30d,
    }


def _get_club(db: Session, club_id: UUID) -> tuple[Club, ClubSuscripcion]:
    fila = db.execute(
        select(Club, ClubSuscripcion)
        .join(ClubSuscripcion, ClubSuscripcion.club_id == Club.id)
        .where(Club.id == club_id)
    ).one_or_none()
    if fila is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Club no encontrado.")
    return fila[0], fila[1]


def _detalle(db: Session, club_id: UUID) -> PlataformaClubDetalle:
    club, sus = _get_club(db, club_id)
    ahora = datetime.now(timezone.utc)
    desde = ahora - timedelta(days=30)

    admin = db.scalar(select(AdminUsuario).where(AdminUsuario.club_id == club.id))
    canchas = db.scalar(
        select(func.count()).select_from(Cancha).where(
            Cancha.club_id == club.id, Cancha.activo.is_(True)
        )
    ) or 0
    por_estado = dict(
        db.execute(
            select(Reserva.estado, func.count())
            .where(Reserva.club_id == club.id, Reserva.creado_en >= desde)
            .group_by(Reserva.estado)
        ).all()
    )
    cfg = db.scalar(select(ConfiguracionClub).where(ConfiguracionClub.club_id == club.id))
    reservas_totales = db.scalar(
        select(func.count()).select_from(Reserva).where(Reserva.club_id == club.id)
    ) or 0
    acciones = db.scalars(
        select(PlataformaAccion)
        .where(PlataformaAccion.club_id == club.id)
        .order_by(PlataformaAccion.created_at.desc())
        .limit(_LIMITE_ACCIONES)
    ).all()

    return PlataformaClubDetalle(
        **_resumen(club, sus, admin, canchas, sum(por_estado.values()), ahora),
        observaciones=sus.observaciones,
        trial_inicia_en=sus.trial_inicia_en,
        reservas_confirmadas_30d=por_estado.get("CONFIRMADA", 0),
        reservas_vencidas_30d=por_estado.get("EXPIRADA", 0),
        reservas_totales=reservas_totales,
        config=PlataformaClubConfig(
            direccion=cfg.direccion,
            alias_transferencia=cfg.alias_transferencia,
            telefono_whatsapp=cfg.telefono_whatsapp,
        ) if cfg else None,
        logo_url=url_logo(club.logo_key),
        canchas_detalle=db.scalars(
            select(Cancha).where(Cancha.club_id == club.id).order_by(*orden_canchas())
        ).all(),
        acciones=[
            PlataformaAccionOut(
                id=a.id,
                accion=a.accion,
                detalle=a.detalle,
                usuario=a.usuario.nombre if a.usuario else None,
                created_at=a.created_at,
            )
            for a in acciones
        ],
    )


def _error_de_negocio(exc: Exception) -> HTTPException:
    if isinstance(exc, IntegrityError):
        return HTTPException(
            status.HTTP_409_CONFLICT,
            detail="Ya existe un club o un usuario con esos datos.",
        )
    return HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(exc))


# ---------- Clubes ----------

@router.get("/clubes", response_model=list[PlataformaClubResumen])
def listar_clubes(
    db: Session = Depends(get_db),
    _: PlataformaUsuario = Depends(get_current_plataforma_usuario),
):
    ahora = datetime.now(timezone.utc)
    canchas, reservas = _conteos(db, ahora - timedelta(days=30))
    filas = db.execute(
        select(Club, ClubSuscripcion, AdminUsuario)
        .join(ClubSuscripcion, ClubSuscripcion.club_id == Club.id)
        .outerjoin(AdminUsuario, AdminUsuario.club_id == Club.id)
        .order_by(Club.created_at.desc())
    ).all()
    return [
        _resumen(club, sus, admin, canchas.get(club.id, 0), reservas.get(club.id, 0), ahora)
        for club, sus, admin in filas
    ]


@router.get("/clubes/{club_id}", response_model=PlataformaClubDetalle)
def ver_club(
    club_id: UUID,
    db: Session = Depends(get_db),
    _: PlataformaUsuario = Depends(get_current_plataforma_usuario),
):
    return _detalle(db, club_id)


@router.post(
    "/clubes",
    response_model=PlataformaClubCreado,
    status_code=status.HTTP_201_CREATED,
)
def crear_club(
    payload: PlataformaClubCrear,
    db: Session = Depends(get_db),
    usuario: PlataformaUsuario = Depends(get_current_plataforma_usuario),
):
    password = _password_temporal()
    try:
        club = club_service.create_club(
            db,
            name=payload.nombre,
            subdomain=payload.subdominio,
            username=payload.admin_username,
            email=payload.admin_email,
            password=password,
            plan=payload.plan,
            court_count=payload.canchas,
            duracion_turno=payload.duracion_turno,
        )
        _registrar(db, usuario, club, "CLUB_CREADO", f"Plan {payload.plan}, {payload.canchas} canchas")
        db.commit()
    except (club_service.ClubProvisioningError, IntegrityError) as exc:
        db.rollback()
        raise _error_de_negocio(exc)

    return PlataformaClubCreado(club=_detalle(db, club.id), password_temporal=password)


def _accion_de_suscripcion(db, usuario, club_id, funcion, accion, detalle=None, **kwargs):
    club, _ = _get_club(db, club_id)
    try:
        funcion(db, club.subdominio, **kwargs)
        _registrar(db, usuario, club, accion, detalle)
        db.commit()
    except club_service.ClubProvisioningError as exc:
        db.rollback()
        raise _error_de_negocio(exc)
    return _detalle(db, club.id)


@router.post("/clubes/{club_id}/activar-basico", response_model=PlataformaClubDetalle)
def activar_basico(
    club_id: UUID,
    db: Session = Depends(get_db),
    usuario: PlataformaUsuario = Depends(get_current_plataforma_usuario),
):
    return _accion_de_suscripcion(
        db, usuario, club_id, club_service.activate_basic, "PLAN_BASICO_ACTIVADO"
    )


@router.post("/clubes/{club_id}/suspender", response_model=PlataformaClubDetalle)
def suspender(
    club_id: UUID,
    db: Session = Depends(get_db),
    usuario: PlataformaUsuario = Depends(get_current_plataforma_usuario),
):
    return _accion_de_suscripcion(
        db, usuario, club_id, club_service.suspend_club, "CLUB_SUSPENDIDO"
    )


@router.post("/clubes/{club_id}/reactivar", response_model=PlataformaClubDetalle)
def reactivar(
    club_id: UUID,
    db: Session = Depends(get_db),
    usuario: PlataformaUsuario = Depends(get_current_plataforma_usuario),
):
    return _accion_de_suscripcion(
        db, usuario, club_id, club_service.reactivate_club, "CLUB_REACTIVADO"
    )


@router.post("/clubes/{club_id}/extender-prueba", response_model=PlataformaClubDetalle)
def extender_prueba(
    club_id: UUID,
    payload: PlataformaExtenderPrueba,
    db: Session = Depends(get_db),
    usuario: PlataformaUsuario = Depends(get_current_plataforma_usuario),
):
    return _accion_de_suscripcion(
        db,
        usuario,
        club_id,
        club_service.extend_trial,
        "PRUEBA_EXTENDIDA",
        f"+{payload.dias} días",
        days=payload.dias,
    )


@router.patch("/clubes/{club_id}/notas", response_model=PlataformaClubDetalle)
def guardar_notas(
    club_id: UUID,
    payload: PlataformaNotas,
    db: Session = Depends(get_db),
    usuario: PlataformaUsuario = Depends(get_current_plataforma_usuario),
):
    club, sus = _get_club(db, club_id)
    sus.observaciones = payload.observaciones.strip() or None
    _registrar(db, usuario, club, "NOTAS_EDITADAS")
    db.commit()
    return _detalle(db, club.id)


@router.post("/clubes/{club_id}/eliminar", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_club(
    club_id: UUID,
    payload: PlataformaClubEliminar,
    db: Session = Depends(get_db),
    usuario: PlataformaUsuario = Depends(get_current_plataforma_usuario),
):
    """Borra el club y todo lo suyo. No se puede deshacer.

    Para confirmar hay que mandar el subdominio exacto del club. La base borra
    en cascada suscripción, admin, canchas, configuración, reservas, turnos
    fijos, bloqueos, fotos e historial; el logo y los archivos de las fotos se
    borran del almacenamiento aparte.
    """
    club, _ = _get_club(db, club_id)
    if payload.confirmacion.strip().lower() != club.subdominio:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="El subdominio no coincide: el club no se eliminó.",
        )

    subdominio, logo = club.subdominio, club.logo_key
    fotos = list(db.scalars(select(FotoClub.clave).where(FotoClub.club_id == club.id)))
    reservas = db.scalar(
        select(func.count()).select_from(Reserva).where(Reserva.club_id == club.id)
    ) or 0
    # DELETE directo: la base hace el borrado en cascada de todas las tablas.
    db.execute(delete(Club).where(Club.id == club.id))
    db.commit()

    # El historial del club se borra con él: queda registro en el log.
    logger.warning(
        "Club eliminado desde el panel: %s (%s reservas) por %s",
        subdominio, reservas, usuario.email,
    )
    if logo:
        try:
            get_almacenamiento().borrar(logo)
        except Exception:
            logger.exception("No se pudo borrar el logo %s del club eliminado", logo)
    for clave in fotos:
        try:
            get_almacenamiento().borrar(clave)
        except Exception:
            logger.exception("No se pudo borrar la foto %s del club eliminado", clave)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
