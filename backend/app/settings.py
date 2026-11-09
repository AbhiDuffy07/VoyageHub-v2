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
    # Optional override. Normally left empty: the key list is at a fixed path under SUPABASE_URL.
    supabase_jwks_url: str | None = None

    @field_validator("supabase_url", "supabase_jwks_url")
    @classmethod
    def _must_be_https(cls, value: str | None) -> str | None:
        # `NAME=` with nothing after it (e.g. a copied .env.example) means "not set".
        if value is None or not value.strip():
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

    @property
    def jwks_url(self) -> str:
        """Where the project's public signing keys are (Supabase fixes the path, per its docs)."""
        if self.supabase_jwks_url is not None:
            return self.supabase_jwks_url
        if self.supabase_url is None:
            raise RuntimeError("SUPABASE_URL is not set")
        return f"{self.supabase_url}/auth/v1/.well-known/jwks.json"


@lru_cache
def get_settings() -> Settings:
    return Settings()
