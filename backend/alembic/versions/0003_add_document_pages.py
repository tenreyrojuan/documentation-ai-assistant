"""Add document_pages table for persisted per-page Markdown

Revision ID: 0003_add_document_pages
Revises: 0002_add_users_and_auth
Create Date: 2026-11-26 04:20:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0003_add_document_pages"
down_revision: str | None = "0002_add_users_and_auth"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "document_pages",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "document_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("documents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("page_number", sa.Integer(), nullable=False),
        sa.Column("markdown_content", sa.Text(), nullable=False),
        sa.Column("char_count", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint("document_id", "page_number", name="uq_document_page_number"),
        sa.CheckConstraint("page_number >= 1", name="ck_document_pages_page_number"),
        sa.CheckConstraint("char_count > 0", name="ck_document_pages_char_count"),
    )
    op.create_index("idx_document_pages_document_id", "document_pages", ["document_id"])


def downgrade() -> None:
    op.drop_index("idx_document_pages_document_id", table_name="document_pages")
    op.drop_table("document_pages")
