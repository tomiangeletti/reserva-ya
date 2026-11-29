from datetime import datetime, timedelta, timezone
import secrets

import bcrypt
import jwt

from .config import settings



def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(
        password.encode("utf-8"), password_hash.encode("utf-8")
    )


# Alcances de los tokens: el de un admin de club no sirve en el panel de la
# plataforma y viceversa.
SCOPE_CLUB = "club"
SCOPE_PLATAFORMA = "plataforma"


def create_access_token(
    subject: str,
    scope: str = SCOPE_CLUB,
    expire_minutes: int | None = None,
) -> str:
    now = datetime.now(timezone.utc)
    minutes = expire_minutes or settings.jwt_expire_minutes
    payload = {
        "sub": subject,
        "scope": scope,
        "iat": now,
        "exp": now + timedelta(minutes=minutes),
    }
    return jwt.encode(
        payload, settings.jwt_secret, algorithm=settings.jwt_algorithm
    )


def decode_access_token(token: str, scope: str = SCOPE_CLUB) -> str:
    """Devuelve el `sub` del token si es válido y tiene el alcance pedido.

    Los tokens de club emitidos antes de agregar `scope` no lo traen; se
    aceptan como de club hasta que venzan.
    """
    payload = jwt.decode(
        token, settings.jwt_secret, algorithms=[settings.jwt_algorithm]
    )
    if payload.get("scope", SCOPE_CLUB) != scope:
        raise jwt.InvalidTokenError("El token no corresponde a este panel.")
    return payload["sub"]

def generate_reset_token() -> str:
    return secrets.token_urlsafe(32)

