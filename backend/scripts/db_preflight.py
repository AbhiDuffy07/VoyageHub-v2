"""Read-only look at the target Supabase project before any migration is applied.

Usage (from backend/): .venv\Scripts\python -m scripts.db_preflight <project_ref>
The session is read-only, so the database refuses any write. The connection string is never
printed; errors show only the exception type and SQLSTATE.
"""

import sys

import psycopg

from app.settings import get_settings

ROLES = ("anon", "authenticated", "service_role", "postgres", "catalogue_importer", "api_server")

QUERIES: dict[str, str] = {
    "server_version": "show server_version",
    "current_user": "select current_user",
    "role_flags (super, createrole, createdb, bypassrls)": (
        "select rolsuper, rolcreaterole, rolcreatedb, rolbypassrls from pg_roles"
        " where rolname = current_user"
    ),
    "createrole_self_grant": "show createrole_self_grant",
    "public tables": (
        "select coalesce(string_agg(tablename, ', ' order by tablename), '(none)')"
        " from pg_tables where schemaname = 'public'"
    ),
    "public schema owner": (
        "select pg_get_userbyid(nspowner) from pg_namespace where nspname = 'public'"
    ),
    "roles present": (
        "select coalesce(string_agg(rolname, ', ' order by rolname), '(none)') from pg_roles"
        " where rolname = any(%(roles)s)"
    ),
    "auth.users rows": "select count(*) from auth.users",
    "extensions": "select string_agg(extname, ', ' order by extname) from pg_extension",
    "public default-privilege entries": (
        "select count(*) from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace"
        " where n.nspname = 'public'"
    ),
    "supabase_migrations.schema_migrations exists": (
        "select to_regclass('supabase_migrations.schema_migrations') is not null"
    ),
    "supabase_migrations columns": (
        "select coalesce(string_agg(column_name || ' ' || data_type, ', '"
        " order by ordinal_position), '(table missing)') from information_schema.columns"
        " where table_schema = 'supabase_migrations' and table_name = 'schema_migrations'"
    ),
    "can SET ROLE authenticated / anon / service_role": (
        "select pg_has_role(current_user, 'authenticated', 'set'),"
        " pg_has_role(current_user, 'anon', 'set'),"
        " pg_has_role(current_user, 'service_role', 'set')"
    ),
    "ADMIN OPTION on authenticated (needed for 'grant authenticated to api_server')": (
        "select coalesce(bool_or(m.admin_option), false) from pg_auth_members m"
        " join pg_roles r on r.oid = m.roleid join pg_roles u on u.oid = m.member"
        " where r.rolname = 'authenticated' and u.rolname = current_user"
    ),
}


def main(project_ref: str) -> int:
    url = get_settings().database_url
    if url is None:
        print("DATABASE_URL is not set in backend/.env")
        return 2
    try:
        conn = psycopg.connect(url.get_secret_value(), connect_timeout=15)
    except psycopg.Error as exc:
        print(f"could not connect: {type(exc).__name__} sqlstate={exc.sqlstate}")
        return 1
    with conn:
        conn.read_only = True
        info = conn.info
        print(
            f"connection points at project {project_ref}: "
            f"{project_ref in f'{info.user}{info.host}'}"
        )
        print(f"database: {info.dbname}, tls: {conn.pgconn.ssl_in_use}")
        with conn.cursor() as cur:
            for label, sql in QUERIES.items():
                try:
                    cur.execute(sql, {"roles": list(ROLES)} if "%(roles)s" in sql else None)
                    row = cur.fetchone()
                    print(f"{label}: {', '.join(str(v) for v in row)}")
                except psycopg.Error as exc:
                    conn.rollback()
                    print(f"{label}: ERROR {type(exc).__name__} sqlstate={exc.sqlstate}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python -m scripts.db_preflight <project_ref>")
    sys.exit(main(sys.argv[1]))
