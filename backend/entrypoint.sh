#!/bin/sh
set -e

# Espera a que la base de datos esté lista (por si el healthcheck de compose no alcanza)
python - <<'PY'
import time

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.config import settings

# Usa la URL ya normalizada (postgres:// -> postgresql+psycopg://).
url = make_url(settings.database_url)
# Para el log: a dónde intenta conectar, sin la contraseña.
print(
    f"Conectando a la base: usuario={url.username} host={url.host} "
    f"puerto={url.port} base={url.database} query={dict(url.query) or '-'}",
    flush=True,
)


def sin_clave(texto: str) -> str:
    return texto.replace(url.password, "***") if url.password else texto


# connect_timeout: que un host que no responde no cuelgue cada intento.
engine = create_engine(url, connect_args={"connect_timeout": 5})
ultimo_error = None
for intento in range(30):
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        break
    except Exception as exc:
        ultimo_error = exc
        if intento == 0:
            # El primer error alcanza para diagnosticar; no repito el mismo 30 veces.
            print(f"Primer intento fallido: {type(exc).__name__}: {sin_clave(str(exc))}", flush=True)
        time.sleep(1)
else:
    raise SystemExit(
        "Base de datos no disponible tras 30 intentos. Último error: "
        f"{type(ultimo_error).__name__}: {sin_clave(str(ultimo_error))}"
    )
PY

# Aplica las migraciones (crea/actualiza el esquema)
alembic upgrade head

# La creación de clubes y administradores se realiza explícitamente mediante
# comandos administrativos; no se ejecuta ningún seed en producción.

exec "$@"
