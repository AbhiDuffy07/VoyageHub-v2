"""One way to open the database connection, with the safety checks. Never prints the URL."""

import psycopg

from app.settings import get_settings


def connect(project_ref: str, *, read_only: bool) -> psycopg.Connection:
    url = get_settings().admin_database_url
    if url is None:
        raise SystemExit(
            "ADMIN_DATABASE_URL is not set in backend/.env (it used to be DATABASE_URL)"
        )
    try:
        conn = psycopg.connect(url.get_secret_value(), connect_timeout=15)
    except psycopg.Error as exc:
        raise SystemExit(
            f"could not connect: {type(exc).__name__} sqlstate={exc.sqlstate}"
        ) from None
    if project_ref not in f"{conn.info.user}{conn.info.host}":
        conn.close()
        raise SystemExit(f"DATABASE_URL does not point at project {project_ref}; refusing to go on")
    conn.read_only = read_only
    return conn
