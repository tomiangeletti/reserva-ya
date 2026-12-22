from datetime import date, time, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    BloqueoPuntual,
    Cancha,
    Reserva,
    TurnoFijo,
)
from ..schemas import (
    BloqueoPuntualCreate,
    BloqueoPuntualOut,
    CanchaCreate,
    CanchaGrillaOut,
    CanchaOut,
    CanchaUpdate,
    SlotGrilla,
    TurnoFijoCreate,
    TurnoFijoOut,
)
from ..slots import (
    ESTADOS_ACTIVOS,
    ConfiguracionHorariaInvalida,
    SinConfiguracionError,
    _cierre_como_fin,
    DIAS_PLURAL,
    _turno_slots,
    conflictos_con_nueva_grilla,
    dias_cerrados,
    generar_horas,
    grilla_de_dia,
    horas_de_cancha,
    hoy_local,
    orden_canchas,
    slots_del_dia,
    hora_fin_valida,
    validar_configuracion_horaria,
)
from ..tenant import AdminTenant, get_current_admin_tenant

router = APIRouter(tags=["admin"])


def _validar_cancha_y_hora(
    db: Session,
    cancha_id: UUID,
    hora,
    club_id: UUID,
) -> Cancha:
    cancha = db.scalar(
        select(Cancha).where(
            Cancha.id == cancha_id,
            Cancha.club_id == club_id,
            Cancha.activo.is_(True),
        )
    )
    if cancha is None or not cancha.activo:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Cancha no encontrada o inactiva"
        )
    if hora not in horas_de_cancha(cancha):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, detail="Horario fuera de la grilla de la cancha"
        )
    return cancha


def _slot_out(hora: time, info: dict) -> SlotGrilla:
    return SlotGrilla(
        hora_inicio=hora,
        estado=info["estado"],
        reserva_id=info["reserva_id"],
        motivo=info["motivo"],
        nombre=info["nombre"],
        precio=info.get("precio"),
    )


# ---------- Gestión de canchas ----------

CAMPOS_GRILLA = ("hora_apertura", "hora_cierre", "duracion_turno")
# Campos del precio dinámico: en un PATCH, null explícito = deshabilitarlo.
CAMPOS_PRECIO_DINAMICO = ("precio_desde_hora", "precio_diferencial")


def _limpiar_texto(valor: str) -> str:
    """Saca espacios de más: "  Fútbol   5 " → "Fútbol 5"."""
    return " ".join(valor.split())


def _validar_horario(apertura, cierre, duracion) -> list[time]:
    try:
        return validar_configuracion_horaria(apertura, cierre, duracion)
    except ConfiguracionHorariaInvalida as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(exc))


def _validar_precio_dinamico(desde: time | None, diferencial, horas: list[time]) -> None:
    """Valida el precio dinámico con los valores finales de la cancha."""
    if (desde is None) != (diferencial is None):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail=(
                "Para el precio dinámico completá la hora \"a partir de\" y el "
                "precio desde ese horario, o deshabilitalo."
            ),
        )
    if desde is None:
        return
    if desde not in horas:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail=(
                f"La hora \"a partir de\" del precio dinámico ({desde:%H:%M}) no "
                "es el inicio de un turno de la cancha. Elegí otra hora "
                "\"a partir de\" o deshabilitá el precio dinámico."
            ),
        )
    if desde == horas[0]:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail=(
                f"El precio dinámico no puede arrancar en el primer turno "
                f"({desde:%H:%M}): sería un precio único. Elegí una hora posterior "
                "o cambiá el precio por turno."
            ),
        )


def _nombre_repetido() -> HTTPException:
    return HTTPException(
        status.HTTP_409_CONFLICT, detail="Ya hay una cancha con ese nombre en el club."
    )


@router.get("/canchas/todas", response_model=list[CanchaOut])
def listar_todas_las_canchas(
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    """Todas las canchas del club, también las desactivadas."""
    return db.scalars(
        select(Cancha)
        .where(Cancha.club_id == tenant.club.id)
        .order_by(Cancha.activo.desc(), *orden_canchas())
    ).all()


@router.post("/canchas", response_model=CanchaOut, status_code=status.HTTP_201_CREATED)
def crear_cancha(
    payload: CanchaCreate,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    horas = _validar_horario(
        payload.hora_apertura, payload.hora_cierre, payload.duracion_turno
    )
    _validar_precio_dinamico(payload.precio_desde_hora, payload.precio_diferencial, horas)
    datos = payload.model_dump()
    datos["nombre"] = _limpiar_texto(datos["nombre"])
    datos["deporte"] = _limpiar_texto(datos["deporte"])
    cancha = Cancha(club_id=tenant.club.id, activo=True, **datos)
    db.add(cancha)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _nombre_repetido()
    db.refresh(cancha)
    return cancha


@router.patch("/canchas/{cancha_id}", response_model=CanchaOut)
def actualizar_cancha(
    cancha_id: UUID,
    payload: CanchaUpdate,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    cancha = db.scalar(
        select(Cancha).where(Cancha.id == cancha_id, Cancha.club_id == tenant.club.id)
    )
    if cancha is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Cancha no encontrada")

    # Un null explícito no borra un campo obligatorio: se ignora. Los del
    # precio dinámico son opcionales: null se guarda (lo deshabilita).
    cambios = {
        campo: valor
        for campo, valor in payload.model_dump(exclude_unset=True).items()
        if valor is not None or campo in CAMPOS_PRECIO_DINAMICO
    }
    for campo in ("nombre", "deporte"):
        if campo in cambios:
            cambios[campo] = _limpiar_texto(cambios[campo])

    nuevo = {campo: cambios.get(campo, getattr(cancha, campo)) for campo in CAMPOS_GRILLA}
    if any(nuevo[c] != getattr(cancha, c) for c in CAMPOS_GRILLA):
        horas = _validar_horario(
            nuevo["hora_apertura"], nuevo["hora_cierre"], nuevo["duracion_turno"]
        )
        conflictos = conflictos_con_nueva_grilla(
            db,
            tenant.club.id,
            cancha.id,
            horas,
            nuevo["hora_cierre"],
            nuevo["duracion_turno"],
        )
        if conflictos:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                detail=(
                    "No se puede cambiar el horario o la duración del turno de "
                    f"{cancha.nombre}: {', '.join(conflictos)} no coinciden con la "
                    "nueva grilla. Cancelalos o liberalos primero, o elegí un "
                    "horario compatible."
                ),
            )

    # Con la grilla final (la nueva si cambió) la hora "a partir de" guardada
    # o enviada tiene que seguir siendo inicio de un turno.
    if any(c in cambios for c in (*CAMPOS_GRILLA, *CAMPOS_PRECIO_DINAMICO)):
        _validar_precio_dinamico(
            cambios.get("precio_desde_hora", cancha.precio_desde_hora),
            cambios.get("precio_diferencial", cancha.precio_diferencial),
            generar_horas(
                nuevo["hora_apertura"], nuevo["hora_cierre"], nuevo["duracion_turno"]
            ),
        )

    if cambios.get("activo") is False and cancha.activo:
        reservas_futuras = db.scalar(
            select(func.count())
            .select_from(Reserva)
            .where(
                Reserva.club_id == tenant.club.id,
                Reserva.cancha_id == cancha.id,
                Reserva.fecha >= hoy_local(),
                Reserva.estado.in_(ESTADOS_ACTIVOS),
            )
        )
        if reservas_futuras:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                detail=(
                    f"{cancha.nombre} tiene {reservas_futuras} reserva(s) activa(s) "
                    "desde hoy. Cancelalas antes de desactivarla."
                ),
            )
        quedan = db.scalar(
            select(func.count())
            .select_from(Cancha)
            .where(
                Cancha.club_id == tenant.club.id,
                Cancha.activo.is_(True),
                Cancha.id != cancha.id,
            )
        )
        if not quedan:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                detail="El club tiene que tener al menos una cancha activa.",
            )

    for campo, valor in cambios.items():
        setattr(cancha, campo, valor)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _nombre_repetido()
    db.refresh(cancha)
    return cancha


@router.get("/canchas/grilla", response_model=list[CanchaGrillaOut])
def grilla_todas_las_canchas(
    fecha: date,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    try:
        datos = grilla_de_dia(db, fecha, club_id=tenant.club.id)
    except SinConfiguracionError as exc:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc))
    return [
        CanchaGrillaOut(
            cancha_id=c["cancha_id"],
            cancha_nombre=c["cancha_nombre"],
            deporte=c["deporte"],
            duracion_turno=c["duracion_turno"],
            precio=c["precio"],
            slots=[_slot_out(hora, info) for hora, info in sorted(c["slots"].items())],
        )
        for c in datos
    ]


@router.get("/canchas/{cancha_id}/grilla", response_model=list[SlotGrilla])
def grilla_dia(
    cancha_id: UUID,
    fecha: date,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    cancha = db.scalar(
        select(Cancha).where(
            Cancha.id == cancha_id,
            Cancha.club_id == tenant.club.id,
            Cancha.activo.is_(True),
        )
    )
    if cancha is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Cancha no encontrada"
        )
    try:
        slots = slots_del_dia(
            db,
            cancha_id,
            fecha,
            club_id=tenant.club.id,
        )
    except SinConfiguracionError as exc:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc))
    return [_slot_out(hora, info) for hora, info in sorted(slots.items())]


@router.get("/turnos-fijos", response_model=list[TurnoFijoOut])
def listar_turnos_fijos(
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    return db.scalars(
        select(TurnoFijo)
        .where(TurnoFijo.club_id == tenant.club.id)
        .order_by(TurnoFijo.dia_semana, TurnoFijo.hora_inicio)
    ).all()


@router.post(
    "/turnos-fijos", response_model=TurnoFijoOut, status_code=status.HTTP_201_CREATED
)
def crear_turno_fijo(
    payload: TurnoFijoCreate,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    cancha = _validar_cancha_y_hora(
        db,
        payload.cancha_id,
        payload.hora_inicio,
        tenant.club.id,
    )
    horas = horas_de_cancha(cancha)

    if payload.dia_semana in dias_cerrados(db, tenant.club.id):
        dia = DIAS_PLURAL[payload.dia_semana]
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail=(
                f"El club no abre los {dia}. Habilitá ese día en "
                "\"Días de apertura\" para cargar un turno fijo."
            ),
        )

    if payload.hora_fin is not None:
        if not hora_fin_valida(
            payload.hora_fin, horas, cancha.hora_cierre, cancha.duracion_turno
        ):
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="El horario de fin debe ser un final válido de la grilla de la cancha",
            )
        if payload.hora_fin != _cierre_como_fin(cancha.hora_cierre) and payload.hora_fin <= payload.hora_inicio:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="El horario de fin debe ser posterior al inicio",
            )

    nuevos = set(_turno_slots(payload.hora_inicio, payload.hora_fin, horas))
    existentes = db.scalars(
        select(TurnoFijo).where(
            TurnoFijo.club_id == tenant.club.id,
            TurnoFijo.cancha_id == payload.cancha_id,
            TurnoFijo.dia_semana == payload.dia_semana,
        )
    ).all()
    for turno in existentes:
        if set(_turno_slots(turno.hora_inicio, turno.hora_fin, horas)) & nuevos:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                detail="Ya existe un turno fijo que cubre ese horario",
            )

    turno = TurnoFijo(
        club_id=tenant.club.id,
        **payload.model_dump(exclude={"club_id"}),
    )
    db.add(turno)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail="Ya existe ese turno fijo para esa cancha/día/hora",
        )
    db.refresh(turno)
    return turno


@router.delete("/turnos-fijos/{turno_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_turno_fijo(
    turno_id: UUID,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    turno = db.scalar(
        select(TurnoFijo).where(
            TurnoFijo.id == turno_id,
            TurnoFijo.club_id == tenant.club.id,
        )
    )
    if turno is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Turno fijo no encontrado"
        )
    db.delete(turno)
    db.commit()


@router.patch("/turnos-fijos/{turno_id}", response_model=TurnoFijoOut)
def alternar_turno_fijo(
    turno_id: UUID,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    turno = db.scalar(
        select(TurnoFijo).where(
            TurnoFijo.id == turno_id,
            TurnoFijo.club_id == tenant.club.id,
        )
    )
    if turno is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Turno fijo no encontrado"
        )
    turno.activo = not turno.activo
    db.commit()
    db.refresh(turno)
    return turno


@router.get("/bloqueos-puntuales", response_model=list[BloqueoPuntualOut])
def listar_bloqueos_puntuales(
    fecha: date | None = None,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    query = select(BloqueoPuntual).where(
        BloqueoPuntual.club_id == tenant.club.id
    )
    if fecha is not None:
        query = query.where(BloqueoPuntual.fecha == fecha)
    return db.scalars(
        query.order_by(BloqueoPuntual.fecha, BloqueoPuntual.hora_inicio)
    ).all()


@router.post(
    "/bloqueos-puntuales",
    response_model=BloqueoPuntualOut,
    status_code=status.HTTP_201_CREATED,
)
def crear_bloqueo_puntual(
    payload: BloqueoPuntualCreate,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    _validar_cancha_y_hora(
        db,
        payload.cancha_id,
        payload.hora_inicio,
        tenant.club.id,
    )

    hay_reserva = db.scalar(
        select(Reserva.id).where(
            Reserva.club_id == tenant.club.id,
            Reserva.cancha_id == payload.cancha_id,
            Reserva.fecha == payload.fecha,
            Reserva.hora_inicio == payload.hora_inicio,
            Reserva.estado.in_(ESTADOS_ACTIVOS),
        )
    )
    if hay_reserva:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail="Ya existe una reserva para ese horario",
        )

    bloqueo = BloqueoPuntual(
        club_id=tenant.club.id,
        **payload.model_dump(exclude={"club_id"}),
        creado_por=tenant.admin.username,
    )
    db.add(bloqueo)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT, detail="Ese horario ya está bloqueado"
        )
    db.refresh(bloqueo)
    return bloqueo


@router.delete(
    "/bloqueos-puntuales/{bloqueo_id}", status_code=status.HTTP_204_NO_CONTENT
)
def eliminar_bloqueo_puntual(
    bloqueo_id: UUID,
    tenant: AdminTenant = Depends(get_current_admin_tenant),
    db: Session = Depends(get_db),
):
    bloqueo = db.scalar(
        select(BloqueoPuntual).where(
            BloqueoPuntual.id == bloqueo_id,
            BloqueoPuntual.club_id == tenant.club.id,
        )
    )
    if bloqueo is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail="Bloqueo no encontrado"
        )
    db.delete(bloqueo)
    db.commit()
