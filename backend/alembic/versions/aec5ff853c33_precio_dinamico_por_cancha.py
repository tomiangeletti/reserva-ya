"""precio dinamico por cancha

Revision ID: aec5ff853c33
Revises: be88c744fb84
Create Date: 2026-12-22 15:02:03.369850

Agrega a cada cancha un precio que rige a partir de una hora. Las dos columnas
son nullable (null = sin precio dinámico), así que la versión anterior del
backend sigue funcionando mientras corre la migración.

Autogenerate también propuso renombrar índices y constraints que quedaron con
sufijo "_new" de la migración a UUID; no tienen que ver con este cambio y se
sacaron a mano.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'aec5ff853c33'
down_revision: Union[str, Sequence[str], None] = 'be88c744fb84'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('canchas', sa.Column('precio_desde_hora', sa.Time(), nullable=True))
    op.add_column(
        'canchas',
        sa.Column('precio_diferencial', sa.Numeric(precision=10, scale=2), nullable=True),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('canchas', 'precio_diferencial')
    op.drop_column('canchas', 'precio_desde_hora')
