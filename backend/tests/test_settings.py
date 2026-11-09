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
