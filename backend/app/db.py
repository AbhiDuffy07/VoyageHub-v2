"""The database layer: a pool of `api_server` connections, and the two ways to use one.

* `as_user(claims)`: for anything done on behalf of a signed-in user. Inside one transaction it
  switches to the `authenticated` role and sets that user's verified token claims, so every RLS
  policy applies to the backend exactly as it does to the app.
* `as_server()`: for the backend's own tables (caches, AI usage, plan requests, exchange rates).

Endpoints that use this are plain `def` (FastAPI runs them in a thread pool). psycopg's async
API cannot run on Windows' default event loop, which would break local development.
Rule for callers: never hold a transaction open while waiting on an outside service (AI, weather);
the role's idle-in-transaction timeout would close it.
"""

import json
import logging
from collections.abc import Generator
from contextlib import contextmanager
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from fastapi import HTTPException, Request
from psycopg import Connection
from psycopg_pool import ConnectionPool

from app.auth import AuthenticatedUser

logger = logging.getLogger(__name__)

# libpq's default is `prefer`: it quietly falls back to plain text if TLS is blocked.
_WEAK_SSL_MODES = {"disable", "allow", "prefer"}


def require_tls(url: str) -> str:
    """The same postgresql:// URL, but never allowed to fall back to an unencrypted connection.

    A missing or weak sslmode becomes `require`; a stricter one (verify-ca, verify-full) is kept.
    (verify-full with Supabase's CA certificate is a deploy-phase item, see backend.md.)
    """
    parts = urlsplit(url)
    if parts.scheme not in {"postgresql", "postgres"}:
        raise ValueError("expected a postgresql:// URL")  # never echo the URL: it holds a password
    query = parse_qsl(parts.query, keep_blank_values=True)
    modes = [value for key, value in query if key == "sslmode"]
    if modes and modes[-1] not in _WEAK_SSL_MODES:
        return url
    query = [(key, value) for key, value in query if key != "sslmode"]
    query.append(("sslmode", "require"))
    return urlunsplit(parts._replace(query=urlencode(query)))


EXPECTED_ROLE = "api_server"
POOL_MIN_SIZE = 1
# Cloud Run runs at most 2 instances, so at most 10 server-side connections in production.
POOL_MAX_SIZE = 5
POOL_WAIT_SECONDS = 10.0
# Idle connections are dropped quickly so an old Cloud Run revision gives its slots back soon
# after a deploy (the role's CONNECTION LIMIT is in migration 9).
POOL_MAX_IDLE_SECONDS = 120.0
POOL_MAX_LIFETIME_SECONDS = 1800.0
OPEN_TIMEOUT_SECONDS = 15.0


class Database:
    def __init__(self, pool: ConnectionPool) -> None:
        self._pool = pool

    @classmethod
    def from_url(cls, url: str, *, max_size: int = POOL_MAX_SIZE) -> "Database":
        pool = ConnectionPool(
            require_tls(url),
            min_size=POOL_MIN_SIZE,
            max_size=max_size,
            open=False,
            # Supavisor's transaction mode cannot run prepared statements; off is safe in both.
            kwargs={"prepare_threshold": None},
            timeout=POOL_WAIT_SECONDS,
            max_idle=POOL_MAX_IDLE_SECONDS,
            max_lifetime=POOL_MAX_LIFETIME_SECONDS,
            check=ConnectionPool.check_connection,
        )
        return cls(pool)

    def open(self) -> None:
        """Connect, then refuse to run unless this really is the api_server login."""
        self._pool.open(wait=True, timeout=OPEN_TIMEOUT_SECONDS)
        try:
            with self.as_server() as conn:
                role = conn.execute("select current_user").fetchone()[0]
        except Exception:
            self._pool.close()
            raise
        if role != EXPECTED_ROLE:
            self._pool.close()
            raise RuntimeError(
                f"API_DATABASE_URL must log in as {EXPECTED_ROLE}, not {role}. "
                "The admin URL belongs in ADMIN_DATABASE_URL and is for migrations only."
            )

    def close(self) -> None:
        self._pool.close()

    @contextmanager
    def as_server(self) -> Generator[Connection]:
        with self._pool.connection() as conn, conn.transaction():
            yield conn

    @contextmanager
    def as_user(self, user: AuthenticatedUser) -> Generator[Connection]:
        # Only verify_access_token makes an AuthenticatedUser, so hand-built or unverified claims
        # cannot get in by mistake. The checks run before any connection is taken.
        if not isinstance(user, AuthenticatedUser):
            raise TypeError("as_user needs the AuthenticatedUser that verify_access_token returns")
        if str(user.claims.get("sub")) != str(user.id):
            raise ValueError("the sub claim does not match the user id")
        with self.as_server() as conn:
            conn.execute("set local role authenticated")
            # Bound parameter, never string-built; `true` = this transaction only, so a pooled
            # connection cannot carry one user's identity into the next request.
            conn.execute(
                "select set_config('request.jwt.claims', %s, true)",
                (json.dumps(dict(user.claims)),),
            )
            yield conn


def get_db(request: Request) -> Database:
    """FastAPI dependency: the app's database, or 503 when none is configured."""
    db = getattr(request.app.state, "db", None)
    if db is None:
        logger.error("a database was needed but API_DATABASE_URL is not set")
        raise HTTPException(503, "The database is not available right now.")
    return db
