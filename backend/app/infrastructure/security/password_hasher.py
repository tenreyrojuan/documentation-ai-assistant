import asyncio
import hashlib
import hmac
import secrets

_SCRYPT_N = 2**14
_SCRYPT_R = 8
_SCRYPT_P = 1
_SALT_BYTES = 16
_KEY_BYTES = 32


def _hash_sync(plain_password: str) -> str:
    salt = secrets.token_bytes(_SALT_BYTES)
    derived = hashlib.scrypt(
        plain_password.encode("utf-8"),
        salt=salt,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=_KEY_BYTES,
    )
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${salt.hex()}${derived.hex()}"


def _verify_sync(plain_password: str, password_hash: str) -> bool:
    parts = password_hash.split("$")
    if len(parts) != 6 or parts[0] != "scrypt":
        return False
    try:
        n_cost = int(parts[1])
        r_cost = int(parts[2])
        p_cost = int(parts[3])
        salt = bytes.fromhex(parts[4])
        expected = bytes.fromhex(parts[5])
    except ValueError:
        return False

    derived = hashlib.scrypt(
        plain_password.encode("utf-8"),
        salt=salt,
        n=n_cost,
        r=r_cost,
        p=p_cost,
        dklen=len(expected),
    )
    return hmac.compare_digest(derived, expected)


class ScryptPasswordHasher:
    """Memory-hard scrypt password hasher executed off the async event loop."""

    async def hash_password(self, plain_password: str) -> str:
        return await asyncio.to_thread(_hash_sync, plain_password)

    async def verify_password(self, plain_password: str, password_hash: str) -> bool:
        return await asyncio.to_thread(_verify_sync, plain_password, password_hash)
