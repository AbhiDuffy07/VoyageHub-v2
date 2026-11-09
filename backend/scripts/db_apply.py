"""Apply supabase/migrations/*.sql to the project in DATABASE_URL.

Usage (from backend/): .venv\\Scripts\\python -m scripts.db_apply <project_ref> [--apply]
Without --apply it is a dry run: it lists the files and what is already recorded, and writes
nothing. Each file runs in one transaction together with its tracking row, so a failure leaves
nothing half-applied. Applied files are never run again; a changed file is refused.
"""

import sys

import psycopg

from scripts.connection import connect
from scripts.sql_files import discover_migrations, plan

TRACKING_TABLE = "migration_tracking.applied_migrations"
# Supabase's own supabase_migrations.schema_migrations does not exist on a new project, so we
# keep our own table, in a schema the Supabase API does not expose, closed to every client role.
BOOTSTRAP = f"""
create schema if not exists migration_tracking;
revoke all on schema migration_tracking from public, anon, authenticated;
create table if not exists {TRACKING_TABLE} (
  version    text primary key check (version ~ '^[0-9]{{14}}$'),
  name       text not null,
  filename   text not null,
  checksum   text not null,
  applied_at timestamptz not null default now()
);
revoke all on table {TRACKING_TABLE} from public, anon, authenticated;
alter table {TRACKING_TABLE} enable row level security;
"""


def recorded_checksums(conn: psycopg.Connection) -> dict[str, str]:
    exists = conn.execute("select to_regclass(%s) is not null", (TRACKING_TABLE,)).fetchone()[0]
    if not exists:
        return {}
    query = f"select version, checksum from {TRACKING_TABLE}"  # noqa: S608 (constant name)
    return dict(conn.execute(query).fetchall())


def main(project_ref: str, *, apply: bool) -> int:
    migrations = discover_migrations()
    with connect(project_ref, read_only=not apply) as conn:
        if apply:
            conn.execute(BOOTSTRAP)
            conn.commit()
        try:
            steps = plan(migrations, recorded_checksums(conn))
        except ValueError as exc:
            print(f"refused: {exc}")
            return 1
        print(f"{'APPLY' if apply else 'DRY RUN'} against project {project_ref}")
        for m, status in steps:
            print(f"  {m.version}  {m.filename:<45} sha256={m.checksum}  [{status}]")
        if not apply:
            print("nothing written. Re-run with --apply to apply the pending files.")
            return 0
        conn.commit()  # end the read's implicit transaction, so each file below gets its own
        for m, status in steps:
            if status == "applied":
                continue
            try:
                with conn.transaction():
                    conn.execute(m.sql)
                    conn.execute(
                        f"insert into {TRACKING_TABLE} (version, name, filename, checksum)"  # noqa: S608
                        " values (%s, %s, %s, %s)",
                        (m.version, m.name, m.filename, m.checksum),
                    )
            except psycopg.Error as exc:
                print(f"FAILED {m.filename}: {type(exc).__name__} sqlstate={exc.sqlstate}")
                print(f"  {exc.diag.message_primary}")
                print("  this file was rolled back; earlier files stay applied and recorded.")
                return 1
            print(f"applied {m.filename}")
    return 0


if __name__ == "__main__":
    args = sys.argv[1:]
    if len(args) not in (1, 2) or (len(args) == 2 and args[1] != "--apply"):
        sys.exit("usage: python -m scripts.db_apply <project_ref> [--apply]")
    sys.exit(main(args[0], apply=len(args) == 2))
