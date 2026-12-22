from datetime import date, datetime, time
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

ESTADO_RESERVA = ("PENDIENTE", "CONFIRMADA", "EXPIRADA", "CANCELADA")


# ---------- Auth ----------
class LoginRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=6)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class AdminMe(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str


# ---------- Canchas ----------
class CanchaCreate(BaseModel):
    nombre: str = Field(min_length=1, max_length=100)
    deporte: str = Field(min_length=1, max_length=50)
    precio: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    # 0 = la cancha no pide seña: la reserva queda confirmada al hacerla.
    monto_senia: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    duracion_turno: int = Field(ge=30, le=240, multiple_of=5)
    hora_apertura: time
    hora_cierre: time
    # Precio dinámico (opcional): desde esa hora de inicio el turno cobra
    # precio_diferencial. Van los dos o ninguno (lo valida el router).
    precio_desde_hora: time | None = None
    precio_diferencial: Decimal | None = Field(
        default=None, gt=0, max_digits=10, decimal_places=2
    )


class CanchaUpdate(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=100)
    deporte: str | None = Field(default=None, min_length=1, max_length=50)
    precio: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    monto_senia: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    duracion_turno: int | None = Field(default=None, ge=30, le=240, multiple_of=5)
    hora_apertura: time | None = None
    hora_cierre: time | None = None
    activo: bool | None = None
    # A diferencia del resto, acá un null explícito sí se guarda: mandar los
    # dos en null deshabilita el precio dinámico.
    precio_desde_hora: time | None = None
    precio_diferencial: Decimal | None = Field(
        default=None, gt=0, max_digits=10, decimal_places=2
    )


class CanchaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    nombre: str
    activo: bool
    deporte: str
    precio: Decimal
    monto_senia: Decimal
    duracion_turno: int
    hora_apertura: time
    hora_cierre: time
    precio_desde_hora: time | None = None
    precio_diferencial: Decimal | None = None


# ---------- Turnos fijos ----------
class TurnoFijoCreate(BaseModel):
    cancha_id: UUID
    dia_semana: int = Field(ge=0, le=6)
    hora_inicio: time
    hora_fin: time | None = None
    nombre: str = Field(min_length=1, max_length=150)


class TurnoFijoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cancha_id: UUID
    dia_semana: int
    hora_inicio: time
    hora_fin: time | None
    nombre: str | None
    activo: bool


# ---------- Bloqueos puntuales ----------
class BloqueoPuntualCreate(BaseModel):
    cancha_id: UUID
    fecha: date
    hora_inicio: time
    motivo: str = Field(min_length=1, max_length=200)


class BloqueoPuntualOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cancha_id: UUID
    fecha: date
    hora_inicio: time
    motivo: str
    creado_por: str


# ---------- Reservas ----------
class ReservaCreate(BaseModel):
    cancha_id: UUID
    fecha: date
    hora_inicio: time
    nombre_cliente: str = Field(min_length=1, max_length=150)
    telefono_cliente: str = Field(min_length=6, max_length=30)


class ReservaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cancha_id: UUID
    fecha: date
    hora_inicio: time
    nombre_cliente: str
    telefono_cliente: str
    precio_cancha: Decimal
    monto_senia: Decimal
    estado: str
    creado_en: datetime
    expira_en: datetime | None
    confirmado_en: datetime | None


class ReservaAdminOut(ReservaOut):
    cancha_nombre: str


# ---------- Disponibilidad / grilla ----------
class SlotPublico(BaseModel):
    hora_inicio: time
    disponible: bool
    # Precio de ese turno (tiene en cuenta el precio dinámico de la cancha).
    precio: Decimal


class SlotGrilla(BaseModel):
    hora_inicio: time
    estado: str
    reserva_id: UUID | None = None
    motivo: str | None = None
    nombre: str | None = None
    # Precio de ese turno según la cancha (tiene en cuenta el precio dinámico).
    precio: Decimal | None = None


class CanchaGrillaOut(BaseModel):
    cancha_id: UUID
    cancha_nombre: str
    deporte: str
    duracion_turno: int
    precio: Decimal
    slots: list[SlotGrilla]


class ReservasPendientesCount(BaseModel):
    count: int


# ---------- Configuracion ----------
class ConfiguracionClubOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    direccion: str
    alias_transferencia: str
    telefono_whatsapp: str
    club_nombre: str = ""
    logo_url: str | None = None
    # Días de la semana en que abre el club (0=domingo ... 6=sábado).
    dias_abiertos: list[int] = [0, 1, 2, 3, 4, 5, 6]
    # URLs de las fotos del club en orden (la primera es la portada).
    fotos: list[str] = []


class DiasAperturaUpdate(BaseModel):
    # Días de la semana en que abre el club (0=domingo ... 6=sábado). Los que
    # no están en la lista quedan cerrados.
    dias_abiertos: list[Annotated[int, Field(ge=0, le=6)]] = Field(max_length=7)


class FotoClubOut(BaseModel):
    id: UUID
    url: str
    orden: int


class FotosClubOrden(BaseModel):
    """Ids de todas las fotos del club, en el orden nuevo."""

    ids: list[UUID] = Field(max_length=5)


class ConfiguracionClubUpdate(BaseModel):
    direccion: str | None = Field(default=None, min_length=1, max_length=255)
    alias_transferencia: str | None = Field(
        default=None, min_length=1, max_length=100
    )
    telefono_whatsapp: str | None = Field(default=None, max_length=30)

# ---------- Password Reset ----------
class ForgotPasswordRequest(BaseModel):
    # No se usa EmailStr: rechaza dominios reservados (.test, .localhost) que
    # create_club sí acepta. Solo se busca entre los admins existentes del club.
    email: str = Field(min_length=3, max_length=255, pattern=r"^[^@\s]+@[^@\s]+$")

class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8)


# ---------- Panel interno de la plataforma ----------
PLAN_CLUB = ("FREE", "BASICO")


class PlataformaLoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=200)


class PlataformaMe(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: str
    nombre: str


class PlataformaClubResumen(BaseModel):
    """Una fila del listado de clubes."""

    id: UUID
    nombre: str
    subdominio: str
    url: str
    plan: str
    # Estado guardado en la base y estado real (por ejemplo, TRIAL con la
    # prueba vencida se muestra como VENCIDO).
    estado: str
    estado_efectivo: str
    trial_expira_en: datetime | None
    activada_en: datetime | None
    creado_en: datetime
    admin_username: str | None
    admin_email: str | None
    ultimo_login_en: datetime | None
    canchas: int
    reservas_30d: int


class PlataformaAccionOut(BaseModel):
    id: UUID
    accion: str
    detalle: str | None
    usuario: str | None
    created_at: datetime


class PlataformaClubConfig(BaseModel):
    direccion: str
    alias_transferencia: str
    telefono_whatsapp: str


class PlataformaClubDetalle(PlataformaClubResumen):
    observaciones: str | None
    trial_inicia_en: datetime | None
    reservas_confirmadas_30d: int
    reservas_vencidas_30d: int
    reservas_totales: int
    config: PlataformaClubConfig | None
    logo_url: str | None
    canchas_detalle: list[CanchaOut]
    acciones: list[PlataformaAccionOut]


class PlataformaClubEliminar(BaseModel):
    # Hay que escribir el subdominio del club para confirmar.
    confirmacion: str = Field(min_length=1, max_length=80)


class PlataformaClubCrear(BaseModel):
    nombre: str = Field(min_length=1, max_length=150)
    subdominio: str = Field(min_length=1, max_length=80)
    admin_username: str = Field(min_length=3, max_length=50)
    admin_email: EmailStr
    plan: str = Field(default="FREE", pattern="^(FREE|BASICO)$")
    canchas: int = Field(default=3, ge=1, le=50)
    duracion_turno: int = Field(default=90, ge=30, le=240)


class PlataformaClubCreado(BaseModel):
    club: PlataformaClubDetalle
    # Se muestra una sola vez para pasársela al dueño del club.
    password_temporal: str


class PlataformaExtenderPrueba(BaseModel):
    dias: int = Field(ge=1, le=90)


class PlataformaNotas(BaseModel):
    observaciones: str = Field(default="", max_length=500)
