import re
from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# The AI providers app/ai/client.py knows how to call (each has a fixed URL there).
AI_PROVIDER_NAMES = ("groq", "gemini", "openrouter")
# Tried in this order; providers without a key are skipped. Free-tier model names change often,
# so they are configuration (checked 2026-11-23): gemini-flash-latest is Google's moving alias,
# openrouter/free is OpenRouter's router over whatever free models exist.
DEFAULT_AI_MODELS = "groq:openai/gpt-oss-120b,gemini:gemini-flash-latest,openrouter:openrouter/free"
_AI_MODEL_ITEM = re.compile(rf"^({'|'.join(AI_PROVIDER_NAMES)}):\S+$")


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
    # Server-only key for the Auth admin API (account deletion). A legacy service_role JWT or a
    # new sb_secret_ key. Never in the app, never logged.
    supabase_service_role_key: SecretStr | None = None

    # Published catalogue (public files, not a secret).
    catalogue_base_url: str = "https://voyagehub-catalogue.pages.dev"
    # AI planner. Keys are optional: with none set, plans are built by the rules path.
    ai_models: str = DEFAULT_AI_MODELS
    groq_api_key: SecretStr | None = None
    gemini_api_key: SecretStr | None = None
    openrouter_api_key: SecretStr | None = None
    ai_timeout_seconds: float = Field(default=25.0, gt=0, le=55)
    # Per instance, in memory (see app/limits.py).
    rate_limit_per_min: int = Field(default=60, ge=1)
    plan_ai_per_hour: int = Field(default=10, ge=1)
    # Weather requests that must call Open-Meteo (cache misses), per user.
    weather_fetch_per_hour: int = Field(default=30, ge=1)

    @field_validator(
        "groq_api_key",
        "gemini_api_key",
        "openrouter_api_key",
        "supabase_service_role_key",
        mode="before",
    )
    @classmethod
    def _empty_key_is_unset(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("ai_models")
    @classmethod
    def _known_providers(cls, value: str) -> str:
        items = [item.strip() for item in value.split(",") if item.strip()]
        if not all(_AI_MODEL_ITEM.match(item) for item in items):
            raise ValueError(f"each item must be provider:model, provider in {AI_PROVIDER_NAMES}")
        return ",".join(items)

    @field_validator("catalogue_base_url", mode="before")
    @classmethod
    def _catalogue_https(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return "https://voyagehub-catalogue.pages.dev"
        if isinstance(value, str) and not value.strip().startswith("https://"):
            raise ValueError("must start with https://")
        return value.strip().rstrip("/") if isinstance(value, str) else value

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

    def ai_keys(self) -> dict[str, str | None]:
        """Provider name -> key, for app.ai.client.providers_from. Never log the result."""
        keys = {
            "groq": self.groq_api_key,
            "gemini": self.gemini_api_key,
            "openrouter": self.openrouter_api_key,
        }
        return {name: key.get_secret_value() if key else None for name, key in keys.items()}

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
