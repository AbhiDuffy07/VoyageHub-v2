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


def test_database_url_is_a_secret_and_never_shown_in_repr(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:hunter2@host:5432/db")
    settings = Settings(_env_file=None)
    assert "hunter2" not in repr(settings)
    assert settings.database_url.get_secret_value().endswith("/db")


def test_database_url_is_optional(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert Settings(_env_file=None).database_url is None
