from datetime import date, datetime, time, timezone
from decimal import Decimal
import uuid


from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    CheckConstraint,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    String,
    Time,
    UniqueConstraint,
    text,
    UUID,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy.types import TypeDecorator

ESTADOS_ACTIVOS = ("PENDIENTE", "CONFIRMADA")


class UTCDateTime(TypeDecorator):
    """DateTime con zona horaria que siempre devuelve valores en UTC.

    Postgres ya lo hace; SQLite pierde la zona y devuelve fechas "naive", que
    no se pueden comparar con datetime.now(timezone.utc).
    """

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is not None and value.tzinfo is not None:
            value = value.astimezone(timezone.utc)
        return value

    def process_result_value(self, value, dialect):
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value


class Base(DeclarativeBase):
    pass


class Cancha(Base):
    __tablename__ = "canchas"
    __table_args__ = (
        UniqueConstraint(
            "club_id",
            "nombre",
            name="uq_cancha_club_nombre",
        ),
        UniqueConstraint(
            "club_id",
            "id",
            name="uq_cancha_club_id",
        ),
    )

    club_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("clubs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    nombre: Mapped[str] = mapped_column(String(100), nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    # Cada cancha tiene su deporte, precio, seña y grilla horaria propios.
    deporte: Mapped[str] = mapped_column(String(50), nullable=False, default="Pádel")
    precio: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    monto_senia: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    # Precio dinámico: desde precio_desde_hora (inclusive) los turnos cobran
    # precio_diferencial. Habilitado = las dos con valor; si no, precio único.
    precio_desde_hora: Mapped[time | None] = mapped_column(Time, nullable=True)
    precio_diferencial: Mapped[Decimal | None] = mapped_column(
        Numeric(10, 2), nullable=True
    )
    duracion_turno: Mapped[int] = mapped_column(Integer, nullable=False, default=90)
    hora_apertura: Mapped[time] = mapped_column(Time, nullable=False)
    hora_cierre: Mapped[time] = mapped_column(Time, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    reservas: Mapped[list["Reserva"]] = relationship(back_populates="cancha")


class TurnoFijo(Base):
    """Bloqueo recurrente semanal (turno fijo del club)."""

    __tablename__ = "turnos_fijos"
    __table_args__ = (
        Index(
            "uq_turno_fijo_club_cancha_dia_hora",
            "club_id",
            "cancha_id",
            "dia_semana",
            "hora_inicio",
            unique=True,
        ),
        ForeignKeyConstraint(
            ["club_id", "cancha_id"],
            ["canchas.club_id", "canchas.id"],
            ondelete="CASCADE",
        ),
    )

    club_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("clubs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cancha_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), nullable=False
    )
    dia_semana: Mapped[int] = mapped_column(Integer)
    hora_inicio: Mapped[time] = mapped_column(Time)
    hora_fin: Mapped[time | None] = mapped_column(Time)
    nombre: Mapped[str | None] = mapped_column(String(150))
    activo: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    cancha: Mapped[Cancha] = relationship()


class BloqueoPuntual(Base):
    """Ocupado por WhatsApp u otro motivo, para una fecha/hora puntual."""

    __tablename__ = "bloqueos_puntuales"
    __table_args__ = (
        Index(
            "uq_bloqueo_club_cancha_fecha_hora",
            "club_id",
            "cancha_id",
            "fecha",
            "hora_inicio",
            unique=True,
        ),
        ForeignKeyConstraint(
            ["club_id", "cancha_id"],
            ["canchas.club_id", "canchas.id"],
            ondelete="CASCADE",
        ),
    )

    club_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("clubs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cancha_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), nullable=False
    )
    fecha: Mapped[date] = mapped_column(Date)
    hora_inicio: Mapped[time] = mapped_column(Time)
    motivo: Mapped[str] = mapped_column(String(200))
    creado_por: Mapped[str] = mapped_column(String(100), default="admin")
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    cancha: Mapped[Cancha] = relationship()


class Reserva(Base):
    __tablename__ = "reservas"
    __table_args__ = (
        Index(
            "uq_reserva_activa_club_cancha_fecha_hora",
            "club_id",
            "cancha_id",
            "fecha",
            "hora_inicio",
            unique=True,
            sqlite_where=text("estado IN ('PENDIENTE', 'CONFIRMADA')"),
            postgresql_where=text("estado IN ('PENDIENTE', 'CONFIRMADA')"),
        ),
        ForeignKeyConstraint(
            ["club_id", "cancha_id"],
            ["canchas.club_id", "canchas.id"],
            ondelete="CASCADE",
        ),
    )

    club_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("clubs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cancha_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), nullable=False
    )
    fecha: Mapped[date] = mapped_column(Date)
    hora_inicio: Mapped[time] = mapped_column(Time)
    nombre_cliente: Mapped[str] = mapped_column(String(150))
    telefono_cliente: Mapped[str] = mapped_column(String(30))
    precio_cancha: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    monto_senia: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    estado: Mapped[str] = mapped_column(String(20), default="PENDIENTE")
    creado_en: Mapped[datetime] = mapped_column(
        UTCDateTime(), default=lambda: datetime.now(timezone.utc)
    )
    expira_en: Mapped[datetime | None] = mapped_column(UTCDateTime())
    confirmado_en: Mapped[datetime | None] = mapped_column(UTCDateTime())
    cancelada_en: Mapped[datetime | None] = mapped_column(
        UTCDateTime()
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    cancha: Mapped[Cancha] = relationship(back_populates="reservas")


class AdminUsuario(Base):
    __tablename__ = "admin_usuario"
    __table_args__ = (
        # Usuario y email son únicos dentro de cada club, no en toda la plataforma.
        UniqueConstraint("club_id", "username", name="uq_admin_usuario_club_username"),
        UniqueConstraint("club_id", "email", name="uq_admin_usuario_club_email"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    username: Mapped[str] = mapped_column(String(50), index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    club_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clubs.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    activo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    ultimo_login_en: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)

    club: Mapped["Club"] = relationship(back_populates="admin",)

class PasswordResetToken(Base):
    __tablename__ = "password_reset_token"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    token: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    admin_usuario_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admin_usuario.id", ondelete="CASCADE")
    )
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    used: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    used_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=True,
    )

class ConfiguracionClub(Base):
    __tablename__ = "configuracion_club"

    club_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("clubs.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    direccion: Mapped[str] = mapped_column(String(255))
    alias_transferencia: Mapped[str] = mapped_column(String(100))
    precio_cancha_default: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    monto_senia_default: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    # Sin uso: el adicional de pelotas se eliminó del producto. Sigue mapeada
    # solo porque la columna es NOT NULL sin server_default en la base; el
    # default de Python la llena al insertar. Se borra junto con las otras
    # columnas sin uso de esta tabla.
    adicional_pelotas: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), default=Decimal("0.00")
    )
    telefono_whatsapp: Mapped[str] = mapped_column(String(30), default="")
    hora_apertura: Mapped[time] = mapped_column(Time)
    hora_cierre: Mapped[time] = mapped_column(Time)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    duracion_turno: Mapped[int] = mapped_column(Integer, nullable=False, default=90)


class DiaApertura(Base):
    """Si el club abre o no un día de la semana (0=domingo, como TurnoFijo).

    Un día sin fila cuenta como abierto: los clubes que nunca tocaron esta
    configuración (o creados por una versión anterior) abren todos los días.
    """

    __tablename__ = "dias_apertura"
    __table_args__ = (
        UniqueConstraint("club_id", "dia_semana", name="uq_dia_apertura_club_dia"),
        CheckConstraint(
            "dia_semana BETWEEN 0 AND 6", name="ck_dias_apertura_dia_semana"
        ),
    )

    club_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("clubs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    dia_semana: Mapped[int] = mapped_column(Integer, nullable=False)
    abierto: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


class Club(Base):
    __tablename__ = "clubs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    nombre: Mapped[str] = mapped_column(String(150), nullable=False)
    slug: Mapped[str] = mapped_column(
        String(80), unique=True, index=True, nullable=False
    )
    subdominio: Mapped[str] = mapped_column(
        String(80), unique=True, index=True, nullable=False
    )
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    # Clave del logo en el almacenamiento (ver storage.py); None = sin logo.
    logo_key: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    suscripcion: Mapped["ClubSuscripcion"] = relationship(
        back_populates="club",
        uselist=False,
        cascade="all, delete-orphan",
    )

    admin: Mapped["AdminUsuario | None"] = relationship(
    back_populates="club",
    uselist=False,
)


class FotoClub(Base):
    """Foto del club que se muestra en /reservar (hasta 5; la de orden 0 es la portada).

    El tope de 5 lo garantiza la base: `orden` va de 0 a 4 y es único por club.
    El único es diferido para poder reordenar en una sola transacción.
    """

    __tablename__ = "fotos_club"
    __table_args__ = (
        # 5 = fotos.MAXIMO_FOTOS. Si cambia el tope, hace falta una migración.
        CheckConstraint("orden >= 0 AND orden < 5", name="ck_fotos_club_orden"),
        UniqueConstraint(
            "club_id",
            "orden",
            name="uq_fotos_club_club_orden",
            deferrable=True,
            initially="DEFERRED",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    club_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("clubs.id", ondelete="CASCADE"),
        nullable=False,
    )
    # Clave del archivo en el almacenamiento (ver storage.py).
    clave: Mapped[str] = mapped_column(String(200), nullable=False)
    orden: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


class ClubSuscripcion(Base):
    __tablename__ = "club_suscripciones"
    __table_args__ = (
        CheckConstraint(
            "plan IN ('FREE', 'BASICO')",
            name="ck_club_suscripciones_plan",
        ),
        CheckConstraint(
            "estado IN ('TRIAL', 'ACTIVO', 'EXPIRADO', 'SUSPENDIDO')",
            name="ck_club_suscripciones_estado",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    club_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("clubs.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )
    plan: Mapped[str] = mapped_column(String(20), nullable=False)
    estado: Mapped[str] = mapped_column(String(20), nullable=False)
    trial_inicia_en: Mapped[datetime | None] = mapped_column(
        UTCDateTime()
    )
    trial_expira_en: Mapped[datetime | None] = mapped_column(
        UTCDateTime()
    )
    activada_en: Mapped[datetime | None] = mapped_column(
        UTCDateTime()
    )
    expira_en: Mapped[datetime | None] = mapped_column(
        UTCDateTime()
    )
    observaciones: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    club: Mapped[Club] = relationship(back_populates="suscripcion")


class PlataformaUsuario(Base):
    """Usuario del panel interno de la plataforma (no pertenece a ningún club)."""

    __tablename__ = "plataforma_usuarios"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    nombre: Mapped[str] = mapped_column(String(100), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    ultimo_login_en: Mapped[datetime | None] = mapped_column(UTCDateTime())
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )


class PlataformaAccion(Base):
    """Registro de lo que hace cada usuario de la plataforma sobre los clubes."""

    __tablename__ = "plataforma_acciones"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    usuario_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("plataforma_usuarios.id", ondelete="SET NULL"),
    )
    club_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("clubs.id", ondelete="CASCADE"),
        index=True,
    )
    accion: Mapped[str] = mapped_column(String(50), nullable=False)
    detalle: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        index=True,
        default=lambda: datetime.now(timezone.utc),
    )

    usuario: Mapped["PlataformaUsuario | None"] = relationship()
