"""Give the api_server role a login and a new random password, and write API_DATABASE_URL.

Run it yourself, in your own terminal (Claude never runs it and never sees the password):
  cd backend
  .venv\\Scripts\\python -m scripts.set_api_password <project_ref>

What it does: makes a random 40-character password; computes its SCRAM-SHA-256 hash locally;
connects with ADMIN_DATABASE_URL and runs ALTER ROLE ... WITH LOGIN PASSWORD '<hash>', so the
plain password never reaches Postgres, its logs, or any SQL editor history; writes
API_DATABASE_URL into backend/.env; then logs in once with it to prove it works. It prints
no password and no connection string. Run it again any time to rotate the password.
"""

import os
import secrets
import string
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import psycopg
from psycopg import sql

from app.db import require_tls
from app.settings import get_settings
from scripts.connection import connect

ROLE = "api_server"
ENV_FILE = Path(__file__).resolve().parents[1] / ".env"
ENV_KEY = "API_DATABASE_URL"
# Letters and digits only: Supabase's docs say special symbols must be percent-encoded in
# connection URLs, and a missed encoding is a classic way to break a login.
ALPHABET = string.ascii_letters + string.digits
PASSWORD_LENGTH = 40  # about 238 bits


def generate_password() -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(PASSWORD_LENGTH))


def build_alter_role(verifier: str) -> sql.Composed:
    """ALTER ROLE cannot take bound parameters, so the hash goes in as a properly quoted literal."""
    return sql.SQL("alter role api_server with login password {}").format(sql.Literal(verifier))


def api_url_from_admin(admin_url: str, password: str) -> str:
    """Same host, port and database as the admin URL, but the api_server login.

    On the pooler the user is `<role>.<project_ref>`; the project suffix is copied from the admin
    user (`postgres.<ref>`). On a direct connection there is no suffix.
    """
    parts = urlsplit(admin_url)
    user = parts.username or ""
    role = f"{ROLE}.{user.split('.', 1)[1]}" if "." in user else ROLE
    port = f":{parts.port}" if parts.port else ""
    netloc = f"{role}:{password}@{parts.hostname}{port}"
    url = urlunsplit((parts.scheme, netloc, parts.path, parts.query, parts.fragment))
    return require_tls(url)  # sslmode=require unless the admin URL already asks for stricter


def upsert_env(path: Path, key: str, value: str) -> None:
    """Set KEY=value in a .env file, keeping every other line. Written atomically."""
    if "\n" in value or "\r" in value:
        raise ValueError("an .env value cannot contain a line break")
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    new_line = f"{key}={value}"
    if any(line.startswith(f"{key}=") for line in lines):
        lines = [new_line if line.startswith(f"{key}=") else line for line in lines]
    else:
        lines.append(new_line)
    fd, temp_name = tempfile.mkstemp(dir=path.parent, prefix=".env.tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write("\n".join(lines) + "\n")
        os.replace(temp_name, path)
    except BaseException:
        Path(temp_name).unlink(missing_ok=True)  # never leave a copy of the secret behind
        raise


def save_url(env_file: Path, api_url: str) -> int:
    """Write API_DATABASE_URL to .env. By now the password HAS changed in the database, so if the
    write fails (on Windows, a file another program has open) say so plainly: the old URL in .env
    no longer works, and running the script again makes a new password and tries again."""
    try:
        upsert_env(env_file, ENV_KEY, api_url)
    except OSError as exc:
        print("PASSWORD CHANGED BUT NOT SAVED: the api_server password in the database is new,")
        print("but backend/.env could not be written, so its old API_DATABASE_URL no longer works.")
        print("Close anything that has backend/.env open, then run the script again.")
        print(f"  ({type(exc).__name__})")
        return 1
    return 0


def main(project_ref: str) -> int:
    password = generate_password()
    with connect(project_ref, read_only=False) as conn:
        if conn.execute("select 1 from pg_roles where rolname = %s", (ROLE,)).fetchone() is None:
            print(f"refused: the role {ROLE} does not exist (apply the migrations first)")
            return 1
        verifier = conn.pgconn.encrypt_password(
            password.encode(), ROLE.encode(), b"scram-sha-256"
        ).decode()
        conn.execute(build_alter_role(verifier))
        conn.commit()
    admin_url = get_settings().admin_database_url
    if admin_url is None:  # connect() already refuses this; kept so the type is clear
        raise SystemExit("ADMIN_DATABASE_URL is not set in backend/.env")
    api_url = api_url_from_admin(admin_url.get_secret_value(), password)
    if save_url(ENV_FILE, api_url) != 0:
        return 1
    try:
        with psycopg.connect(api_url, connect_timeout=15) as check:
            who = check.execute("select current_user").fetchone()[0]
    except psycopg.Error as exc:
        detail = exc.diag.message_primary or "could not connect"
        print(f"password set and written, but the test login failed: sqlstate={exc.sqlstate}")
        print(f"  {detail}")
        print("  (check the pooler login format, or wait a few seconds and run it again)")
        return 1
    print(f"{ROLE} can log in (checked: current_user = {who}); {ENV_KEY} is in backend/.env")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python -m scripts.set_api_password <project_ref>")
    sys.exit(main(sys.argv[1]))
