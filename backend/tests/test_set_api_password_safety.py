"""set_api_password: TLS in the generated URL, and an honest message if .env cannot be written."""

from scripts.set_api_password import api_url_from_admin, save_url

SECRET_URL = "postgresql://api_server:the-new-password@h/db"


def test_the_generated_url_requires_tls_when_the_admin_url_says_nothing():
    admin = "postgresql://postgres.abcref:adminpw@host.example.com:5432/postgres"
    assert api_url_from_admin(admin, "newpw123").endswith("?sslmode=require")


def test_the_generated_url_keeps_a_stricter_mode_from_the_admin_url():
    admin = (
        "postgresql://postgres.abcref:adminpw@host.example.com:5432/postgres?sslmode=verify-full"
    )
    assert api_url_from_admin(admin, "newpw123").endswith("?sslmode=verify-full")


def test_a_weak_mode_in_the_admin_url_is_not_copied():
    admin = "postgresql://postgres.abcref:adminpw@host.example.com:5432/postgres?sslmode=prefer"
    assert api_url_from_admin(admin, "newpw123").endswith("?sslmode=require")


def test_a_failed_env_write_says_clearly_that_the_password_changed_but_was_not_saved(
    tmp_path, monkeypatch, capsys
):
    def locked(*_):
        raise PermissionError("file is in use by another process")

    monkeypatch.setattr("scripts.set_api_password.upsert_env", locked)
    result = save_url(tmp_path / ".env", SECRET_URL)
    out = capsys.readouterr().out
    assert result == 1
    assert "password changed but not saved" in out.lower()
    assert "run the script again" in out.lower()
    assert "the-new-password" not in out  # never print the password or the URL


def test_a_successful_env_write_returns_zero_and_prints_nothing_secret(tmp_path, capsys):
    result = save_url(tmp_path / ".env", SECRET_URL)
    assert result == 0
    assert "the-new-password" not in capsys.readouterr().out
    assert "API_DATABASE_URL=" in (tmp_path / ".env").read_text(encoding="utf-8")
