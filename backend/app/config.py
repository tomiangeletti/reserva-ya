import re

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Secretos de ejemplo que nunca pueden llegar a producción.
SECRETOS_DE_EJEMPLO = {
    "dev-secret-change-me",
    "replace-with-a-long-random-secret",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "postgresql+psycopg://eltunel:eltunel_dev@localhost:5433/eltunel"

    jwt_secret: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 480

    admin_username: str = "admin"
    admin_email: str = "admin@localhost.test"
    admin_password: str = "admin1234"
    seed_demo: bool = False

    resend_api_key: str = ""

    tenant_base_domain: str = "reservas-ya.com.ar"
    club_timezone: str = "America/Argentina/Buenos_Aires"
    # URL pública de cada club; {subdominio} se reemplaza por el del club.
    # En desarrollo: http://{subdominio}.localhost:5173
    club_url_template: str = "https://{subdominio}.reservas-ya.com.ar"

    def club_url(self, subdominio: str) -> str:
        return self.club_url_template.format(subdominio=subdominio).rstrip("/")

    # Panel interno de la plataforma: subdominio reservado y duración de la sesión.
    plataforma_subdominio: str = "panel"
    plataforma_jwt_expire_minutes: int = 240

    environment: str = "development"

    # Con el frontend en Vercel, la API llega a través de un rewrite y el Host
    # es el del backend (algo.onrender.com). El host del club viene entonces
    # en X-Club-Host (lo manda el frontend) o en X-Forwarded-Host (lo agrega
    # Vercel). Solo se leen si esto está activo.
    trust_forwarded_host: bool = False

    # Conexiones a la base. El pooler de Supabase free admite pocas: con 5 + 5
    # queda margen para el backup y para conectarse a mano.
    db_pool_size: int = 5
    db_max_overflow: int = 5

    # Archivos subidos (logos). "local" guarda en MEDIA_DIR (desarrollo);
    # "s3" usa Cloudflare R2 o cualquier servicio compatible con S3.
    storage_backend: str = "local"
    media_dir: str = "media"
    s3_endpoint_url: str = ""
    s3_bucket: str = ""
    s3_access_key_id: str = ""
    s3_secret_access_key: str = ""
    s3_region: str = "auto"

    @field_validator("database_url")
    @classmethod
    def usar_driver_psycopg(cls, valor: str) -> str:
        """Railway y otros proveedores dan la URL como postgres:// o postgresql://.
        SQLAlchemy necesita el driver explícito (psycopg 3)."""
        return re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", valor)

    @model_validator(mode="after")
    def validar_produccion(self) -> "Settings":
        if self.environment != "production":
            return self
        if self.jwt_secret in SECRETOS_DE_EJEMPLO or len(self.jwt_secret) < 32:
            raise ValueError(
                "JWT_SECRET de producción inválido: usá un valor aleatorio de al "
                "menos 32 caracteres (por ejemplo: python -c \"import secrets; "
                "print(secrets.token_urlsafe(48))\")."
            )
        if "localhost" in self.database_url:
            raise ValueError("DATABASE_URL apunta a localhost en producción.")
        return self


settings = Settings()
