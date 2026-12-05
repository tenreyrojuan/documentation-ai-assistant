from uuid import UUID

import pytest

from app.application.use_cases.auth import (
    AuthenticateTokenUseCase,
    LoginUserUseCase,
    RegisterUserUseCase,
)
from app.domain.entities.user import User
from app.domain.exceptions import (
    EmailAlreadyRegisteredError,
    InvalidCredentialsError,
    UnauthorizedError,
)
from app.infrastructure.security.jwt_service import JwtTokenService
from app.infrastructure.security.password_hasher import ScryptPasswordHasher

_TEST_JWT_SECRET = "unit-test-only-ephemeral-signing-secret-32chars"


class InMemoryUserRepository:
    def __init__(self) -> None:
        self.users_by_id: dict[UUID, User] = {}
        self.users_by_email: dict[str, User] = {}

    async def get_by_id(self, user_id: UUID) -> User | None:
        return self.users_by_id.get(user_id)

    async def get_by_email(self, email: str) -> User | None:
        return self.users_by_email.get(email)

    async def create(self, user: User) -> User:
        self.users_by_id[user.id] = user
        self.users_by_email[user.email] = user
        return user


async def test_register_login_and_authenticate_jwt_roundtrip() -> None:
    repo = InMemoryUserRepository()
    hasher = ScryptPasswordHasher()
    token_service = JwtTokenService(secret_key=_TEST_JWT_SECRET, expire_minutes=60)

    register_uc = RegisterUserUseCase(repo, hasher, token_service)
    registered = await register_uc.execute(
        email="Senior@Company.com",
        full_name="Ada Lovelace",
        password="StrongPassword123!",
    )
    assert registered.user.email == "senior@company.com"
    assert registered.user.password_hash.startswith("scrypt$")

    with pytest.raises(EmailAlreadyRegisteredError):
        await register_uc.execute(
            email="senior@company.com",
            full_name="Duplicate",
            password="AnotherPassword123!",
        )

    login_uc = LoginUserUseCase(repo, hasher, token_service)
    logged_in = await login_uc.execute(
        email="SENIOR@company.com",
        password="StrongPassword123!",
    )
    assert logged_in.user.id == registered.user.id

    with pytest.raises(InvalidCredentialsError):
        await login_uc.execute(email="senior@company.com", password="WrongPassword!")

    auth_uc = AuthenticateTokenUseCase(repo, token_service)
    resolved_user = await auth_uc.execute(logged_in.access_token)
    assert resolved_user.id == registered.user.id

    with pytest.raises(UnauthorizedError):
        await auth_uc.execute("not.a.valid.jwt")
