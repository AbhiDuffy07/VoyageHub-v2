from functools import lru_cache
from typing import Literal

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration comes from environment variables only (and a local .env for development)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: Literal["local", "production"] = "local"
    # The postgres admin login. Used ONLY by the migration scripts; never deployed.
    admin_database_url: SecretStr | None = None
    # The api_server login. The only database URL the running backend uses.
    api_database_url: SecretStr | None = None
    supabase_url: str | None = None  # https://<project-ref>.supabase.co
    supabase_jwks_url: str | None = None

    @field_validator("supabase_url", "supabase_jwks_url")
    @classmethod
    def _must_be_https(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip().rstrip("/")
        if not value.startswith("https://"):
            raise ValueError("must start with https://")
        return value

    @property
    def auth_issuer(self) -> str:
        """The `iss` every Supabase access token carries."""
        if self.supabase_url is None:
            raise RuntimeError("SUPABASE_URL is not set")
        return f"{self.supabase_url}/auth/v1"


@lru_cache
def get_settings() -> Settings:
    return Settings()
