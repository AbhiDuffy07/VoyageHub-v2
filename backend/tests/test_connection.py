import pytest
from pydantic import SecretStr

from scripts.connection import connect, project_matches


@pytest.mark.parametrize(
    ("user", "host", "ref", "expected"),
    [
        ("postgres.abcref", "aws-0-x.pooler.supabase.com", "abcref", True),  # pooler login
        ("postgres", "db.abcref.supabase.co", "abcref", True),  # direct connection
        ("postgres.xabcrefx", "aws-0-x.pooler.supabase.com", "abcref", False),  # not a substring
        ("postgres.abcref2", "aws-0-x.pooler.supabase.com", "abcref", False),
        ("postgres.abcref.extra", "aws-0-x.pooler.supabase.com", "abcref", False),
        ("postgres", "db.abcref.evil.example.com", "abcref", False),
        ("postgres", "db.abcref2.supabase.co", "abcref", False),
        ("abcref", "aws-0-x.pooler.supabase.com", "abcref", False),  # the ref alone is no login
        ("postgres", "abcref.example.com", "abcref", False),
        ("postgres.other", "db.abcref.supabase.co", "abcref", False),  # another project's user
    ],
)
def test_the_project_ref_must_match_exactly(user, host, ref, expected):
    assert project_matches(user, host, ref) is expected


class FakeConnection:
    def __init__(self, user, host):
        self.info = type("Info", (), {"user": user, "host": host})()
        self.read_only = None
        self.closed = False

    def close(self):
        self.closed = True


def _patch(monkeypatch, user="postgres.abcref", host="aws-0-x.pooler.supabase.com"):
    seen = {}

    def fake_connect(url, **kwargs):
        seen["url"] = url
        seen["connection"] = FakeConnection(user, host)
        return seen["connection"]

    url = SecretStr("postgresql://postgres.abcref:pw@h:5432/postgres")
    settings = type("S", (), {"admin_database_url": url})()
    monkeypatch.setattr("scripts.connection.get_settings", lambda: settings)
    monkeypatch.setattr("scripts.connection.psycopg.connect", fake_connect)
    return seen


def test_the_admin_connection_requires_tls(monkeypatch):
    seen = _patch(monkeypatch)
    connect("abcref", read_only=True)
    assert "sslmode=require" in seen["url"]


def test_a_connection_to_the_wrong_project_is_closed_and_refused(monkeypatch):
    seen = _patch(monkeypatch, user="postgres.otherref")
    with pytest.raises(SystemExit):
        connect("abcref", read_only=True)
    assert seen["connection"].closed is True
