"""deporte, precio, seña y horario propios de cada cancha

Revision ID: e5a7c9b1d3f2
Revises: d2f6a8c0e4b1
Create Date: 2026-12-13 12:00:00.000000

Hasta ahora el precio, la seña, el horario y la duración del turno eran del
club. Pasan a ser de cada cancha: se copian los valores actuales del club a
todas sus canchas. Las columnas de configuracion_club quedan sin uso.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "e5a7c9b1d3f2"
down_revision: Union[str, Sequence[str], None] = "d2f6a8c0e4b1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_COLUMNAS = (
    ("precio", sa.Numeric(10, 2), "precio_cancha_default"),
    ("monto_senia", sa.Numeric(10, 2), "monto_senia_default"),
    ("duracion_turno", sa.Integer(), "duracion_turno"),
    ("hora_apertura", sa.Time(), "hora_apertura"),
    ("hora_cierre", sa.Time(), "hora_cierre"),
)


def upgrade() -> None:
    op.add_column(
        "canchas",
        sa.Column("deporte", sa.String(50), nullable=False, server_default="Pádel"),
    )
    for nombre, tipo, _ in _COLUMNAS:
        op.add_column("canchas", sa.Column(nombre, tipo, nullable=True))

    asignaciones = ", ".join(f"{nombre} = c.{origen}" for nombre, _, origen in _COLUMNAS)
    op.execute(
        f"""
        UPDATE canchas SET {asignaciones}
        FROM configuracion_club AS c
        WHERE c.club_id = canchas.club_id
        """
    )
    # Canchas de un club sin configuración (no debería pasar): valores por defecto.
    op.execute(
        """
        UPDATE canchas SET
            precio = COALESCE(precio, 30000),
            monto_senia = COALESCE(monto_senia, 5000),
            duracion_turno = COALESCE(duracion_turno, 90),
            hora_apertura = COALESCE(hora_apertura, '09:00'),
            hora_cierre = COALESCE(hora_cierre, '23:00')
        """
    )
    for nombre, _, _ in _COLUMNAS:
        op.alter_column("canchas", nombre, nullable=False)


def downgrade() -> None:
    for nombre, _, _ in reversed(_COLUMNAS):
        op.drop_column("canchas", nombre)
    op.drop_column("canchas", "deporte")
