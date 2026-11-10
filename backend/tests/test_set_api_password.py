import re

import pytest
from psycopg import sql

from scripts.set_api_password import (
    api_url_from_admin,
    build_alter_role,
    generate_password,
    upsert_env,
)


def test_generated_passwords_are_long_alphanumeric_and_different_each_time():
    first, second = generate_password(), generate_password()
    assert re.fullmatch(r"[A-Za-z0-9]{40}", first)
    assert first != second


def test_the_alter_role_statement_carries_only_the_hash():
    verifier = "SCRAM-SHA-256$4096:c2FsdA==$stored:server"
    statement = build_alter_role(verifier)
    assert isinstance(statement, sql.Composed)
    text = statement.as_string()
    assert (
        text
        == "alter role api_server with login password 'SCRAM-SHA-256$4096:c2FsdA==$stored:server'"
    )


def test_a_quote_in_the_hash_cannot_break_out_of_the_statement():
    text = build_alter_role("x'; drop table y; --").as_string()
    assert text.count("'") % 2 == 0
    assert "''" in text  # the quote was doubled, so it stays inside the literal


def test_pooler_url_gets_the_api_role_with_the_same_project_suffix():
    admin = (
        "postgresql://postgres.abcref:adminpw@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"
    )
    url = api_url_from_admin(admin, "newpw123")
    assert (
        url
        == "postgresql://api_server.abcref:newpw123@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"
        "?sslmode=require"
    )
    assert "adminpw" not in url


def test_direct_url_without_a_project_suffix_gets_a_plain_role():
    admin = "postgresql://postgres:adminpw@db.abcref.supabase.co:5432/postgres"
    assert api_url_from_admin(admin, "newpw123").startswith(
        "postgresql://api_server:newpw123@db.abcref"
    )


def test_upsert_env_replaces_an_existing_line_and_keeps_the_others(tmp_path):
    env = tmp_path / ".env"
    env.write_text("A=1\nAPI_DATABASE_URL=old\nB=2\n", encoding="utf-8")
    upsert_env(env, "API_DATABASE_URL", "new")
    assert env.read_text(encoding="utf-8") == "A=1\nAPI_DATABASE_URL=new\nB=2\n"


def test_upsert_env_appends_when_missing_even_without_a_trailing_newline(tmp_path):
    env = tmp_path / ".env"
    env.write_text("A=1", encoding="utf-8")
    upsert_env(env, "API_DATABASE_URL", "new")
    assert env.read_text(encoding="utf-8") == "A=1\nAPI_DATABASE_URL=new\n"


def test_upsert_env_creates_the_file_if_needed(tmp_path):
    env = tmp_path / ".env"
    upsert_env(env, "X", "1")
    assert env.read_text(encoding="utf-8") == "X=1\n"


def test_upsert_env_rejects_a_value_with_a_line_break(tmp_path):
    with pytest.raises(ValueError):
        upsert_env(tmp_path / ".env", "X", "a\nb")


def test_a_failed_write_leaves_no_temp_file_behind(tmp_path, monkeypatch):
    env = tmp_path / ".env"
    env.write_text("A=1\n", encoding="utf-8")

    def broken_replace(*_):
        raise OSError("disk full")

    monkeypatch.setattr("scripts.set_api_password.os.replace", broken_replace)
    with pytest.raises(OSError):
        upsert_env(env, "API_DATABASE_URL", "secret-value")
    assert [p.name for p in tmp_path.iterdir()] == [".env"]
    assert env.read_text(encoding="utf-8") == "A=1\n"
