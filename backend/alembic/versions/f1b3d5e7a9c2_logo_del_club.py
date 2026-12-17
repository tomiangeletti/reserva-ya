"""logo del club

Revision ID: f1b3d5e7a9c2
Revises: e5a7c9b1d3f2
Create Date: 2026-12-17

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f1b3d5e7a9c2"
down_revision: Union[str, Sequence[str], None] = "e5a7c9b1d3f2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("clubs", sa.Column("logo_key", sa.String(length=200), nullable=True))


def downgrade() -> None:
    op.drop_column("clubs", "logo_key")
