from datetime import date, datetime, time, timedelta
from decimal import Decimal
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import settings
from .models import (
    BloqueoPuntual,
    Cancha,
    ConfiguracionClub,
    DiaApertura,
    Reserva,
    TurnoFijo,
)

ESTADOS_ACTIVOS = ("PENDIENTE", "CONFIRMADA")


class SinConfiguracionError(Exception):
    pass


def get_configuracion(
    db: Session,
    club_id: UUID,
) -> ConfiguracionClub:
    config = db.scalar(
        select(ConfiguracionClub)
        .where(ConfiguracionClub.club_id == club_id)
        .limit(1)
    )
    if config is None:
        raise SinConfiguracionError("El club no tiene configuración cargada")
    return config


def _cierre_como_fin(cierre: time) -> time:
    """'23:59' se usa en la config como 'cierra a la medianoche' (00:00)."""
    return time(0, 0) if cierre == time(23, 59) else cierre


DURACION_TURNO_MIN = 30
DURACION_TURNO_MAX = 240
DURACION_TURNO_PASO = 5


class ConfiguracionHorariaInvalida(ValueError):
    pass


def validar_configuracion_horaria(
    apertura: time, cierre: time, duracion_minutos: int
) -> list[time]:
    """Valida duración y horario; devuelve la grilla resultante."""
    if not (
        DURACION_TURNO_MIN <= duracion_minutos <= DURACION_TURNO_MAX
        and duracion_minutos % DURACION_TURNO_PASO == 0
    ):
        raise ConfiguracionHorariaInvalida(
            f"La duración del turno debe estar entre {DURACION_TURNO_MIN} y "
            f"{DURACION_TURNO_MAX} minutos, en múltiplos de {DURACION_TURNO_PASO}."
        )
    if apertura == cierre:
        raise ConfiguracionHorariaInvalida(
            "La hora de apertura y la de cierre no pueden ser iguales."
        )
    horas = generar_horas(apertura, cierre, duracion_minutos)
    if not horas:
        raise ConfiguracionHorariaInvalida(
            "Con ese horario no entra ningún turno de la duración elegida."
        )
    return horas


def ahora_local() -> datetime:
    """Fecha y hora actual en la zona horaria del club (no la del servidor)."""
    return datetime.now(ZoneInfo(settings.club_timezone))


def hoy_local() -> date:
    return ahora_local().date()


def slot_ya_paso(fecha: date, hora_inicio: time) -> bool:
    """True si el turno ya empezó (o es de un día anterior)."""
    ahora = ahora_local()
    if fecha != ahora.date():
        return fecha < ahora.date()
    return hora_inicio <= ahora.time().replace(tzinfo=None)


def generar_horas(apertura: time, cierre: time, duracion_minutos: int) -> list[time]:
    """Grilla de horas de inicio de turno."""
    if duracion_minutos <= 0:
        # Defensa: una duración no positiva haría un loop infinito.
        return []
    minutos = timedelta(minutes=duracion_minutos)
    base = datetime(2000, 1, 1)
    inicio = datetime.combine(base, apertura)
    fin = datetime.combine(base, _cierre_como_fin(cierre))
    if fin <= inicio:
        # Cierre pasada la medianoche (00:00) o una hora menor que la apertura:
        # el cierre pertenece al día siguiente.
        fin += timedelta(days=1)
    horas: list[time] = []
    actual = inicio
    while actual + minutos <= fin:
        horas.append(actual.time())
        actual += minutos
    return horas


def hora_fin_valida(
    hora_fin: time, horas: list[time], cierre: time, duracion_minutos: int
) -> bool:
    """Un fin válido es el final de algún turno de la grilla o el cierre del club."""
    if hora_fin == _cierre_como_fin(cierre):
        return True
    duracion = timedelta(minutes=duracion_minutos)
    base = datetime(2000, 1, 1)
    finales = {(datetime.combine(base, h) + duracion).time() for h in horas}
    return hora_fin in finales


def horas_de_cancha(cancha: Cancha) -> list[time]:
    """Grilla de horas de inicio de turno de una cancha."""
    return generar_horas(cancha.hora_apertura, cancha.hora_cierre, cancha.duracion_turno)


def _minutos_desde_apertura(apertura: time, hora: time) -> int:
    """Posición de una hora en la grilla: minutos desde la apertura.

    Un turno pasada la medianoche (cierre 02:00, por ejemplo) queda después
    que cualquier hora de la tarde, igual que en la grilla.
    """
    minutos = (hora.hour * 60 + hora.minute) - (apertura.hour * 60 + apertura.minute)
    return minutos % (24 * 60)


def tiene_precio_dinamico(cancha: Cancha) -> bool:
    return cancha.precio_desde_hora is not None and cancha.precio_diferencial is not None


def precio_del_turno(cancha: Cancha, hora_inicio: time) -> Decimal:
    """Precio de un turno según su hora de inicio.

    Única regla del precio dinámico: si el turno arranca en la hora "a partir
    de" o después (en el orden de la grilla), cobra el precio diferencial; si
    no, el precio normal de la cancha. La seña no cambia.
    """
    if not tiene_precio_dinamico(cancha):
        return cancha.precio
    apertura = cancha.hora_apertura
    if _minutos_desde_apertura(apertura, hora_inicio) >= _minutos_desde_apertura(
        apertura, cancha.precio_desde_hora
    ):
        return cancha.precio_diferencial
    return cancha.precio


def orden_canchas():
    """Orden de las canchas en listados: por deporte y nombre ("2" antes que "10")."""
    return (Cancha.deporte, func.length(Cancha.nombre), Cancha.nombre)


def conflictos_con_nueva_grilla(
    db: Session,
    club_id: UUID,
    cancha_id: UUID,
    horas: list[time],
    hora_cierre: time,
    duracion_turno: int,
) -> list[str]:
    """Describe lo que quedaría fuera de la grilla nueva de una cancha.

    Todas las ocupaciones (reservas, bloqueos, turnos fijos) se guardan por hora
    de inicio. Si la grilla cambia y alguna deja de coincidir, desaparece de la
    vista y puede solaparse con un turno nuevo, así que no se permite el cambio.
    """
    horas_set = set(horas)
    hoy = hoy_local()
    conflictos: list[str] = []

    reservas = db.scalars(
        select(Reserva).where(
            Reserva.club_id == club_id,
            Reserva.cancha_id == cancha_id,
            Reserva.fecha >= hoy,
            Reserva.estado.in_(ESTADOS_ACTIVOS),
        )
    ).all()
    n = sum(1 for r in reservas if r.hora_inicio not in horas_set)
    if n:
        conflictos.append(f"{n} reserva(s) activa(s)")

    bloqueos = db.scalars(
        select(BloqueoPuntual).where(
            BloqueoPuntual.club_id == club_id,
            BloqueoPuntual.cancha_id == cancha_id,
            BloqueoPuntual.fecha >= hoy,
        )
    ).all()
    n = sum(1 for b in bloqueos if b.hora_inicio not in horas_set)
    if n:
        conflictos.append(f"{n} bloqueo(s) puntual(es)")

    turnos = db.scalars(
        select(TurnoFijo).where(
            TurnoFijo.club_id == club_id,
            TurnoFijo.cancha_id == cancha_id,
        )
    ).all()
    n = sum(
        1
        for t in turnos
        if t.hora_inicio not in horas_set
        or (
            t.hora_fin is not None
            and not hora_fin_valida(t.hora_fin, horas, hora_cierre, duracion_turno)
        )
    )
    if n:
        conflictos.append(f"{n} turno(s) fijo(s)")

    return conflictos


def dia_semana_domingo_inicio(fecha: date) -> int:
    """Convierte fecha a día de semana con 0=domingo."""
    return (fecha.weekday() + 1) % 7


# En plural, para mensajes como "El club no abre los domingos". Índice 0=domingo.
DIAS_PLURAL = ("domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados")


def dias_cerrados(db: Session, club_id: UUID) -> set[int]:
    """Días de la semana (0=domingo) en que el club no abre.

    Un día sin registro en dias_apertura cuenta como abierto.
    """
    return set(
        db.scalars(
            select(DiaApertura.dia_semana).where(
                DiaApertura.club_id == club_id,
                DiaApertura.abierto.is_(False),
            )
        ).all()
    )


def dias_abiertos(db: Session, club_id: UUID) -> list[int]:
    """Días de la semana (0=domingo) en que el club abre, ordenados."""
    cerrados = dias_cerrados(db, club_id)
    return [dia for dia in range(7) if dia not in cerrados]


def club_abre_el(db: Session, club_id: UUID, fecha: date) -> bool:
    return dia_semana_domingo_inicio(fecha) not in dias_cerrados(db, club_id)


def _turno_slots(hora_inicio: time, hora_fin: time | None, horas: list[time]) -> list[time]:
    """Horas de inicio de turno que cubre un turno fijo (rango [inicio, fin))."""
    if hora_fin is None:
        return [h for h in horas if h == hora_inicio]
    if hora_fin > hora_inicio:
        return [h for h in horas if hora_inicio <= h < hora_fin]
    return [h for h in horas if h >= hora_inicio]


def slots_del_dia(
    db: Session,
    cancha_id: UUID,
    fecha: date,
    club_id: UUID,
    cancha: Cancha | None = None,
) -> dict[time, dict]:
    """Estado de cada slot del día para una cancha.

    Devuelve {hora_inicio: {estado, reserva_id, motivo, nombre}} con estado en
    'libre' | 'reserva_pendiente' | 'reserva_confirmada' | 'turno_fijo' | 'bloqueo'.
    La reserva tiene prioridad sobre el resto al pintar un slot.
    """
    if cancha is None:
        cancha = db.scalar(
            select(Cancha).where(Cancha.id == cancha_id, Cancha.club_id == club_id)
        )
    if cancha is None:
        return {}
    horas = horas_de_cancha(cancha)

    reserva_query = select(Reserva).where(
        Reserva.club_id == club_id,
        Reserva.cancha_id == cancha_id,
        Reserva.fecha == fecha,
        Reserva.estado.in_(ESTADOS_ACTIVOS),
    )
    bloqueo_query = select(BloqueoPuntual).where(
        BloqueoPuntual.club_id == club_id,
        BloqueoPuntual.cancha_id == cancha_id,
        BloqueoPuntual.fecha == fecha,
    )
    turno_query = select(TurnoFijo).where(
        TurnoFijo.club_id == club_id,
        TurnoFijo.cancha_id == cancha_id,
        TurnoFijo.activo.is_(True),
        TurnoFijo.dia_semana == dia_semana_domingo_inicio(fecha),
    )
    reservas = db.scalars(reserva_query).all()
    bloqueos = db.scalars(bloqueo_query).all()
    turnos = db.scalars(turno_query).all()

    slots: dict[time, dict] = {
        h: {
            "estado": "libre",
            "reserva_id": None,
            "motivo": None,
            "nombre": None,
        }
        for h in horas
    }

    for reserva in reservas:
        if reserva.hora_inicio in slots:
            slots[reserva.hora_inicio] = {
                "estado": (
                    "reserva_pendiente"
                    if reserva.estado == "PENDIENTE"
                    else "reserva_confirmada"
                ),
                "reserva_id": reserva.id,
                "motivo": None,
                "nombre": reserva.nombre_cliente,
            }

    for bloqueo in bloqueos:
        if (
            bloqueo.hora_inicio in slots
            and slots[bloqueo.hora_inicio]["estado"] == "libre"
        ):
            slots[bloqueo.hora_inicio] = {
                "estado": "bloqueo",
                "reserva_id": None,
                "motivo": bloqueo.motivo,
                "nombre": None,
            }

    for turno in turnos:
        for hora in _turno_slots(turno.hora_inicio, turno.hora_fin, horas):
            if slots[hora]["estado"] == "libre":
                slots[hora] = {
                    "estado": "turno_fijo",
                    "reserva_id": None,
                    "motivo": None,
                    "nombre": turno.nombre,
                }

    for hora, info in slots.items():
        info["precio"] = precio_del_turno(cancha, hora)

    return slots


def grilla_de_dia(
    db: Session,
    fecha: date,
    club_id: UUID,
) -> list[dict]:
    """Grilla de todos los slots de cada cancha activa para un día."""
    canchas = db.scalars(
        select(Cancha)
        .where(
            Cancha.club_id == club_id,
            Cancha.activo.is_(True),
        )
        .order_by(*orden_canchas())
    ).all()
    return [
        {
            "cancha_id": cancha.id,
            "cancha_nombre": cancha.nombre,
            "deporte": cancha.deporte,
            "duracion_turno": cancha.duracion_turno,
            "precio": cancha.precio,
            "slots": slots_del_dia(
                db,
                cancha.id,
                fecha,
                club_id=club_id,
                cancha=cancha,
            ),
        }
        for cancha in canchas
    ]
