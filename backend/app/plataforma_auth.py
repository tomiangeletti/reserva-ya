"""Autenticación del panel interno de la plataforma.

El panel solo responde en el subdominio reservado
(`{PLATAFORMA_SUBDOMINIO}.{TENANT_BASE_DOMAIN}`) y solo acepta tokens con
alcance "plataforma": un token de admin de club no sirve acá.
"""
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import PlataformaUsuario
from .security import SCOPE_PLATAFORMA, decode_access_token
from .tenant import get_request_subdomain, tenant_not_found

_bearer_scheme = HTTPBearer(auto_error=False)


def require_plataforma_host(request: Request) -> None:
    """404 si el pedido no llega por el subdominio del panel."""
    if get_request_subdomain(request) != settings.plataforma_subdominio:
        raise tenant_not_found()


def get_current_plataforma_usuario(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> PlataformaUsuario:
    require_plataforma_host(request)

    no_autenticado = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Sesión inválida o vencida.",
    )
    if credentials is None:
        raise no_autenticado
    try:
        usuario_id = UUID(decode_access_token(credentials.credentials, SCOPE_PLATAFORMA))
    except (InvalidTokenError, ValueError):
        raise no_autenticado

    usuario = db.get(PlataformaUsuario, usuario_id)
    if usuario is None or not usuario.activo:
        raise no_autenticado
    return usuario
