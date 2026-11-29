"""tablas del panel interno de la plataforma

Revision ID: d2f6a8c0e4b1
Revises: b3c5d7e9f1a2
Create Date: 2026-11-29 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "d2f6a8c0e4b1"
down_revision: Union[str, Sequence[str], None] = "b3c5d7e9f1a2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "plataforma_usuarios",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column("email", sa.String(255), nullable=False, unique=True),
        sa.Column("nombre", sa.String(100), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("activo", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("ultimo_login_en", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "plataforma_acciones",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column(
            "usuario_id",
            sa.UUID(),
            sa.ForeignKey("plataforma_usuarios.id", ondelete="SET NULL"),
        ),
        sa.Column(
            "club_id",
            sa.UUID(),
            sa.ForeignKey("clubs.id", ondelete="CASCADE"),
        ),
        sa.Column("accion", sa.String(50), nullable=False),
        sa.Column("detalle", sa.String(500)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_plataforma_acciones_club_id", "plataforma_acciones", ["club_id"])
    op.create_index("ix_plataforma_acciones_created_at", "plataforma_acciones", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_plataforma_acciones_created_at", table_name="plataforma_acciones")
    op.drop_index("ix_plataforma_acciones_club_id", table_name="plataforma_acciones")
    op.drop_table("plataforma_acciones")
    op.drop_table("plataforma_usuarios")
