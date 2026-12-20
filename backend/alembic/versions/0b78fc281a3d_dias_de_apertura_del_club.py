"""dias de apertura del club

Revision ID: 0b78fc281a3d
Revises: f1b3d5e7a9c2
Create Date: 2026-12-20 14:11:35.591086

Tabla nueva con un registro por club y día de la semana. Un día sin registro
cuenta como abierto, así que no hace falta cargar datos: los clubes existentes
siguen abriendo todos los días y la versión anterior del backend, que no
conoce la tabla, sigue funcionando igual.

Autogenerate además propuso renombrar índices y restricciones viejas
(sufijo "_new" de la migración a UUID, etc.). No son parte de este cambio y
se sacaron a mano.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0b78fc281a3d'
down_revision: Union[str, Sequence[str], None] = 'f1b3d5e7a9c2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'dias_apertura',
        sa.Column('club_id', sa.UUID(), nullable=False),
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('dia_semana', sa.Integer(), nullable=False),
        sa.Column('abierto', sa.Boolean(), server_default=sa.text('true'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint('dia_semana BETWEEN 0 AND 6', name='ck_dias_apertura_dia_semana'),
        sa.ForeignKeyConstraint(['club_id'], ['clubs.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('club_id', 'dia_semana', name='uq_dia_apertura_club_dia'),
    )
    op.create_index(op.f('ix_dias_apertura_club_id'), 'dias_apertura', ['club_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_dias_apertura_club_id'), table_name='dias_apertura')
    op.drop_table('dias_apertura')
