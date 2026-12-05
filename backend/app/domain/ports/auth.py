from typing import Protocol
from uuid import UUID

from app.domain.entities.user import User


class UserRepository(Protocol):
    """Persistence port for user accounts."""

    async def get_by_id(self, user_id: UUID) -> User | None: ...

    async def get_by_email(self, email: str) -> User | None: ...

    async def create(self, user: User) -> User: ...


class PasswordHasher(Protocol):
    """Port for non-blocking cryptographic password hashing and verification."""

    async def hash_password(self, plain_password: str) -> str: ...

    async def verify_password(self, plain_password: str, password_hash: str) -> bool: ...


class TokenService(Protocol):
    """Port for issuing and validating authentication tokens."""

    def create_access_token(self, user_id: UUID, email: str) -> str: ...

    def decode_access_token(self, token: str) -> UUID: ...
