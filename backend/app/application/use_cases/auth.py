from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import uuid4

from app.domain.entities.user import User
from app.domain.exceptions import (
    EmailAlreadyRegisteredError,
    InvalidCredentialsError,
    UnauthorizedError,
)
from app.domain.ports.auth import PasswordHasher, TokenService, UserRepository


@dataclass(frozen=True, slots=True)
class AuthSessionResult:
    access_token: str
    user: User


class RegisterUserUseCase:
    """Registers a new account with scrypt password hashing and issues a JWT."""

    def __init__(
        self,
        user_repository: UserRepository,
        password_hasher: PasswordHasher,
        token_service: TokenService,
    ) -> None:
        self._user_repository = user_repository
        self._password_hasher = password_hasher
        self._token_service = token_service

    async def execute(self, email: str, full_name: str, password: str) -> AuthSessionResult:
        normalized_email = email.lower()
        existing = await self._user_repository.get_by_email(normalized_email)
        if existing is not None:
            raise EmailAlreadyRegisteredError("An account with this email already exists.")

        password_hash = await self._password_hasher.hash_password(password)
        now = datetime.now(UTC)
        user = User(
            id=uuid4(),
            email=normalized_email,
            full_name=full_name,
            password_hash=password_hash,
            is_active=True,
            created_at=now,
            updated_at=now,
        )
        created = await self._user_repository.create(user)
        access_token = self._token_service.create_access_token(created.id, created.email)
        return AuthSessionResult(access_token=access_token, user=created)


_DUMMY_SCRYPT_HASH = (
    "scrypt$16384$8$1$00112233445566778899aabbccddeeff$"
    "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff"
)


class LoginUserUseCase:
    """Authenticates an existing user and issues a signed JWT access token."""

    def __init__(
        self,
        user_repository: UserRepository,
        password_hasher: PasswordHasher,
        token_service: TokenService,
    ) -> None:
        self._user_repository = user_repository
        self._password_hasher = password_hasher
        self._token_service = token_service

    async def execute(self, email: str, password: str) -> AuthSessionResult:
        user = await self._user_repository.get_by_email(email.lower())
        if user is None or not user.is_active:
            # Equalize response timing to mitigate account enumeration via login latency.
            await self._password_hasher.verify_password(password, _DUMMY_SCRYPT_HASH)
            raise InvalidCredentialsError("Invalid email or password.")

        valid = await self._password_hasher.verify_password(password, user.password_hash)
        if not valid:
            raise InvalidCredentialsError("Invalid email or password.")

        access_token = self._token_service.create_access_token(user.id, user.email)
        return AuthSessionResult(access_token=access_token, user=user)


class AuthenticateTokenUseCase:
    """Validates a Bearer access token and resolves the active authenticated user."""

    def __init__(
        self,
        user_repository: UserRepository,
        token_service: TokenService,
    ) -> None:
        self._user_repository = user_repository
        self._token_service = token_service

    async def execute(self, token: str) -> User:
        user_id = self._token_service.decode_access_token(token)
        user = await self._user_repository.get_by_id(user_id)
        if user is None or not user.is_active:
            raise UnauthorizedError("Authentication credentials are no longer valid.")
        return user
