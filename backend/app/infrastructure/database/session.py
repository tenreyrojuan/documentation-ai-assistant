from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

_SSL_REQUIRED_MODES: frozenset[str] = frozenset({"require", "verify-ca", "verify-full"})


def normalize_async_database_url(raw_url: str) -> tuple[str, dict[str, Any]]:
    """Normalizes standard PostgreSQL/Neon URLs for SQLAlchemy asyncpg."""
    normalized = raw_url
    if normalized.startswith("postgres://"):
        normalized = f"postgresql+asyncpg://{normalized[len('postgres://') :]}"
    elif normalized.startswith("postgresql://"):
        normalized = f"postgresql+asyncpg://{normalized[len('postgresql://') :]}"

    parts = urlsplit(normalized)
    query_items = parse_qsl(parts.query, keep_blank_values=True)
    filtered_query: list[tuple[str, str]] = []
    connect_args: dict[str, Any] = {}

    for key, value in query_items:
        lower_key = key.lower()
        if lower_key == "sslmode":
            if value.lower() in _SSL_REQUIRED_MODES:
                connect_args["ssl"] = True
            continue
        if lower_key == "channel_binding":
            continue
        filtered_query.append((key, value))

    if parts.hostname and "-pooler." in parts.hostname:
        connect_args["statement_cache_size"] = 0

    clean_url = urlunsplit(
        (parts.scheme, parts.netloc, parts.path, urlencode(filtered_query), parts.fragment)
    )
    return clean_url, connect_args


class DatabaseSessionManager:
    """Manages SQLAlchemy async engine lifecycle and session creation."""

    def __init__(self, database_url: str) -> None:
        if not database_url:
            raise ValueError("DATABASE_URL environment variable must be configured.")
        async_url, connect_args = normalize_async_database_url(database_url)
        self._engine: AsyncEngine = create_async_engine(
            async_url,
            pool_pre_ping=True,
            connect_args=connect_args,
        )
        self._session_factory: async_sessionmaker[AsyncSession] = async_sessionmaker(
            bind=self._engine,
            expire_on_commit=False,
            autoflush=False,
        )

    @asynccontextmanager
    async def session(self) -> AsyncIterator[AsyncSession]:
        async with self._session_factory() as session:
            try:
                yield session
            except Exception:
                await session.rollback()
                raise

    async def dispose(self) -> None:
        await self._engine.dispose()
