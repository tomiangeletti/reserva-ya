from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from sqlalchemy import text

from . import models  # noqa: F401  (registra las tablas en Base.metadata)
from .routers import auth, canchas, canchas_admin, config, disponibilidad, fotos, media, plataforma, reservas
from .scheduler import iniciar_scheduler
from .config import settings
from .database import SessionLocal


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler = iniciar_scheduler()
    yield
    scheduler.shutdown()

is_production = settings.environment == "production"

app = FastAPI(
    title="ReservasYa! API",
    version="1.1.0",
    lifespan=lifespan,
    docs_url=None if is_production else "/docs",
    redoc_url=None if is_production else "/redoc",
    openapi_url=None if is_production else "/openapi.json",
)
app.include_router(auth.router, prefix="/api")
app.include_router(canchas.router, prefix="/api")
app.include_router(config.router, prefix="/api")
app.include_router(fotos.router, prefix="/api")
app.include_router(disponibilidad.router, prefix="/api")
app.include_router(reservas.router, prefix="/api")
app.include_router(canchas_admin.router, prefix="/api")
app.include_router(plataforma.router, prefix="/api")
app.include_router(media.router, prefix="/api")


@app.get("/api/health", include_in_schema=False)
def health():
    """Para el healthcheck del deploy: responde sin club y verifica la base."""
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse({"status": "error", "db": False}, status_code=503)
    return {"status": "ok"}
