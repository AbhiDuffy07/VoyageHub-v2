import pytest
from pydantic import ValidationError

from app.settings import Settings


def test_defaults_to_local(monkeypatch):
    monkeypatch.delenv("ENVIRONMENT", raising=False)
    assert Settings(_env_file=None).environment == "local"


def test_reads_environment_from_the_env_var(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    assert Settings(_env_file=None).environment == "production"


def test_rejects_an_unknown_environment(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "prod-ish")
    with pytest.raises(ValidationError):
        Settings(_env_file=None)


@pytest.mark.parametrize("name", ["ADMIN_DATABASE_URL", "API_DATABASE_URL"])
def test_database_urls_are_secrets_and_never_shown_in_repr(monkeypatch, name):
    monkeypatch.setenv(name, "postgresql://user:hunter2@host:5432/db")
    settings = Settings(_env_file=None)
    assert "hunter2" not in repr(settings)
    assert getattr(settings, name.lower()).get_secret_value().endswith("/db")


def test_database_urls_are_optional(monkeypatch):
    monkeypatch.delenv("ADMIN_DATABASE_URL", raising=False)
    monkeypatch.delenv("API_DATABASE_URL", raising=False)
    settings = Settings(_env_file=None)
    assert settings.admin_database_url is None
    assert settings.api_database_url is None


def test_the_old_database_url_name_is_no_longer_read(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@h/db")
    monkeypatch.delenv("ADMIN_DATABASE_URL", raising=False)
    assert Settings(_env_file=None).admin_database_url is None


def test_issuer_comes_from_the_supabase_url_and_a_trailing_slash_is_dropped(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://abc.supabase.co/")
    assert Settings(_env_file=None).auth_issuer == "https://abc.supabase.co/auth/v1"


def test_issuer_is_an_error_when_supabase_is_not_configured(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    with pytest.raises(RuntimeError, match="SUPABASE_URL"):
        _ = Settings(_env_file=None).auth_issuer


@pytest.mark.parametrize("name", ["SUPABASE_URL", "SUPABASE_JWKS_URL"])
def test_supabase_urls_must_be_https(monkeypatch, name):
    monkeypatch.setenv(name, "http://abc.supabase.co")
    with pytest.raises(ValidationError):
        Settings(_env_file=None)


def test_the_key_list_url_is_derived_from_the_supabase_url(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://abc.supabase.co/")
    monkeypatch.delenv("SUPABASE_JWKS_URL", raising=False)
    assert (
        Settings(_env_file=None).jwks_url == "https://abc.supabase.co/auth/v1/.well-known/jwks.json"
    )


def test_an_explicit_key_list_url_overrides_the_derived_one(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://abc.supabase.co")
    monkeypatch.setenv("SUPABASE_JWKS_URL", "https://keys.example.com/jwks.json")
    assert Settings(_env_file=None).jwks_url == "https://keys.example.com/jwks.json"


def test_the_key_list_url_is_an_error_when_nothing_is_configured(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_JWKS_URL", raising=False)
    with pytest.raises(RuntimeError, match="SUPABASE_URL"):
        _ = Settings(_env_file=None).jwks_url


AI_KEY_NAMES = ["GROQ_API_KEY", "GEMINI_API_KEY", "OPENROUTER_API_KEY"]


@pytest.mark.parametrize("name", AI_KEY_NAMES)
def test_ai_keys_are_secrets_and_empty_means_unset(monkeypatch, name):
    monkeypatch.setenv(name, "sk-hunter2")
    settings = Settings(_env_file=None)
    assert "hunter2" not in repr(settings)
    assert "sk-hunter2" in settings.ai_keys().values()
    monkeypatch.setenv(name, "  ")
    assert getattr(Settings(_env_file=None), name.lower()) is None


def test_ai_models_default_and_validation(monkeypatch):
    monkeypatch.delenv("AI_MODELS", raising=False)
    assert Settings(_env_file=None).ai_models.startswith("groq:")
    monkeypatch.setenv("AI_MODELS", " groq:a , gemini:b ")
    assert Settings(_env_file=None).ai_models == "groq:a,gemini:b"
    for bad in ["openai:gpt", "groq", "groq:"]:
        monkeypatch.setenv("AI_MODELS", bad)
        with pytest.raises(ValidationError):
            Settings(_env_file=None)


def test_catalogue_url_must_be_https_and_empty_means_default(monkeypatch):
    monkeypatch.setenv("CATALOGUE_BASE_URL", "http://example.com")
    with pytest.raises(ValidationError):
        Settings(_env_file=None)
    monkeypatch.setenv("CATALOGUE_BASE_URL", "")
    assert Settings(_env_file=None).catalogue_base_url == "https://voyagehub-catalogue.pages.dev"


@pytest.mark.parametrize("name", ["SUPABASE_URL", "SUPABASE_JWKS_URL"])
def test_an_empty_value_counts_as_not_set(monkeypatch, name):
    # What you get by copying .env.example as it is: `NAME=` with nothing after it.
    monkeypatch.setenv(name, "")
    assert getattr(Settings(_env_file=None), name.lower()) is None


def test_the_service_role_key_is_a_secret_and_empty_means_unset(monkeypatch):
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_do_not_print")
    settings = Settings(_env_file=None)
    assert settings.supabase_service_role_key.get_secret_value() == "sb_secret_do_not_print"
    assert "sb_secret_do_not_print" not in repr(settings)
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "  ")
    assert Settings(_env_file=None).supabase_service_role_key is None
