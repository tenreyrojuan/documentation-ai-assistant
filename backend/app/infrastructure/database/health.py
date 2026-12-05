import logging

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


class PostgresHealthChecker:
    """Checks PostgreSQL connectivity using an active AsyncSession."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def check_connection(self) -> bool:
        try:
            await self._session.execute(text("SELECT 1"))
            return True
        except (SQLAlchemyError, OSError) as exc:
            logger.warning("Database health check failed", extra={"error": str(exc)})
            return False
