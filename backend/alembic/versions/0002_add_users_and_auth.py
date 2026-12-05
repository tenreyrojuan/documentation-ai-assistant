"""Add users table and user_id ownership scoping

Revision ID: 0002_add_users_and_auth
Revises: 0001_initial_schema
Create Date: 2026-11-24 15:40:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0002_add_users_and_auth"
down_revision: str | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("email", sa.String(length=255), nullable=False, unique=True),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column(
            "is_active",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    # Clear pre-auth anonymous dev records before enforcing non-null ownership
    op.execute("DELETE FROM chat_sessions")
    op.execute("DELETE FROM documents")

    op.drop_index("uq_documents_active_file_hash", table_name="documents")
    op.drop_index("idx_documents_created_at", table_name="documents")
    op.add_column(
        "documents",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
    )
    op.create_index(
        "uq_documents_user_active_file_hash",
        "documents",
        ["user_id", "file_hash"],
        unique=True,
        postgresql_where=sa.text("status IN ('PENDING', 'PROCESSING', 'READY')"),
    )
    op.create_index(
        "idx_documents_user_created_at",
        "documents",
        ["user_id", sa.text("created_at DESC")],
    )

    op.drop_index("idx_chat_sessions_updated_at", table_name="chat_sessions")
    op.add_column(
        "chat_sessions",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
    )
    op.create_index(
        "idx_chat_sessions_user_updated_at",
        "chat_sessions",
        ["user_id", sa.text("updated_at DESC")],
    )


def downgrade() -> None:
    op.drop_index("idx_chat_sessions_user_updated_at", table_name="chat_sessions")
    op.drop_column("chat_sessions", "user_id")
    op.create_index(
        "idx_chat_sessions_updated_at",
        "chat_sessions",
        [sa.text("updated_at DESC")],
    )

    op.drop_index("idx_documents_user_created_at", table_name="documents")
    op.drop_index("uq_documents_user_active_file_hash", table_name="documents")
    op.drop_column("documents", "user_id")
    op.create_index(
        "uq_documents_active_file_hash",
        "documents",
        ["file_hash"],
        unique=True,
        postgresql_where=sa.text("status IN ('PENDING', 'PROCESSING', 'READY')"),
    )
    op.create_index(
        "idx_documents_created_at",
        "documents",
        [sa.text("created_at DESC")],
    )

    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
