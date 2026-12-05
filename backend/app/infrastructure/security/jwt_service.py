from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import jwt

from app.domain.exceptions import UnauthorizedError


class JwtTokenService:
    """Signs and validates HS256 JWT access tokens."""

    def __init__(
        self,
        secret_key: str,
        algorithm: str = "HS256",
        expire_minutes: int = 120,
    ) -> None:
        self._secret_key = secret_key
        self._algorithm = algorithm
        self._expire_minutes = expire_minutes

    def _require_secret(self) -> str:
        if len(self._secret_key) < 32:
            raise ValueError("JWT_SECRET_KEY must be configured with at least 32 characters.")
        return self._secret_key

    def create_access_token(self, user_id: UUID, email: str) -> str:
        secret = self._require_secret()
        now = datetime.now(UTC)
        payload: dict[str, Any] = {
            "sub": str(user_id),
            "email": email,
            "iat": now,
            "exp": now + timedelta(minutes=self._expire_minutes),
            "jti": str(uuid4()),
        }
        token: str = jwt.encode(payload, secret, algorithm=self._algorithm)
        return token

    def decode_access_token(self, token: str) -> UUID:
        secret = self._require_secret()
        try:
            decoded: dict[str, Any] = jwt.decode(
                token,
                secret,
                algorithms=[self._algorithm],
                options={"require": ["sub", "exp", "iat"]},
            )
            subject = decoded.get("sub")
            if not isinstance(subject, str):
                raise UnauthorizedError("Invalid token subject.")
            return UUID(subject)
        except UnauthorizedError:
            raise
        except (jwt.PyJWTError, ValueError) as exc:
            raise UnauthorizedError("Invalid or expired authentication token.") from exc
