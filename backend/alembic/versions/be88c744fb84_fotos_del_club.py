"""fotos del club

Revision ID: be88c744fb84
Revises: 0b78fc281a3d
Create Date: 2026-12-20

Tabla nueva: no toca nada existente, así que la versión anterior del backend
sigue funcionando mientras corre.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "be88c744fb84"
down_revision: Union[str, Sequence[str], None] = "0b78fc281a3d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "fotos_club",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("club_id", sa.UUID(), nullable=False),
        sa.Column("clave", sa.String(length=200), nullable=False),
        sa.Column("orden", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("orden >= 0 AND orden < 5", name="ck_fotos_club_orden"),
        sa.ForeignKeyConstraint(["club_id"], ["clubs.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        # Diferido: al reordenar, dos fotos intercambian su orden en la misma transacción.
        sa.UniqueConstraint(
            "club_id",
            "orden",
            name="uq_fotos_club_club_orden",
            deferrable=True,
            initially="DEFERRED",
        ),
    )


def downgrade() -> None:
    op.drop_table("fotos_club")
