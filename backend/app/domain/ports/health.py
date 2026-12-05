from typing import Protocol


class DatabaseHealthPort(Protocol):
    """Port for checking database availability."""

    async def check_connection(self) -> bool: ...
