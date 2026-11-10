"""One way to open the admin database connection, with the safety checks. Never prints the URL."""

import psycopg

from app.db import require_tls
from app.settings import get_settings


def project_matches(user: str, host: str, project_ref: str) -> bool:
    """Is this login really for the project? An EXACT comparison, never a substring.

    Pooler login: `<role>.<project_ref>` (the host is a shared regional one, so only the user says
    which project). Direct connection: plain `<role>` and the host `db.<project_ref>.supabase.co`.
    """
    role, dot, suffix = (user or "").partition(".")
    if dot:
        return suffix == project_ref
    return bool(role) and host == f"db.{project_ref}.supabase.co"


def connect(project_ref: str, *, read_only: bool) -> psycopg.Connection:
    url = get_settings().admin_database_url
    if url is None:
        raise SystemExit(
            "ADMIN_DATABASE_URL is not set in backend/.env (it used to be DATABASE_URL)"
        )
    try:
        # TLS is required, never left to libpq's default of quietly falling back to plain text.
        conn = psycopg.connect(require_tls(url.get_secret_value()), connect_timeout=15)
    except psycopg.Error as exc:
        raise SystemExit(
            f"could not connect: {type(exc).__name__} sqlstate={exc.sqlstate}"
        ) from None
    if not project_matches(conn.info.user, conn.info.host, project_ref):
        conn.close()
        raise SystemExit(f"ADMIN_DATABASE_URL does not point at project {project_ref}; refusing")
    conn.read_only = read_only
    return conn
