"""Apply supabase/migrations/*.sql to the project in DATABASE_URL.

Usage (from backend/):
  .venv\\Scripts\\python -m scripts.db_apply <project_ref> [--apply] [--single-transaction]

Without --apply it is a dry run: it lists the files and what is already recorded, and writes
nothing. By default each file runs in its own transaction together with its tracking row, so a
failure leaves nothing half-applied. With --single-transaction ALL pending files (and the
tracking table itself) share one transaction, so any failure leaves the project untouched; use it
for a first run on an empty project. Applied files are never run again; a changed file is refused.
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
revoke all on schema migration_tracking from public, anon, authenticated, service_role;
create table if not exists {TRACKING_TABLE} (
  version    text primary key check (version ~ '^[0-9]{{14}}$'),
  name       text not null,
  filename   text not null,
  checksum   text not null,
  applied_at timestamptz not null default now()
);
revoke all on table {TRACKING_TABLE} from public, anon, authenticated, service_role;
alter table {TRACKING_TABLE} enable row level security;
"""


def recorded_checksums(conn: psycopg.Connection) -> dict[str, str]:
    exists = conn.execute("select to_regclass(%s) is not null", (TRACKING_TABLE,)).fetchone()[0]
    if not exists:
        return {}
    query = f"select version, checksum from {TRACKING_TABLE}"  # noqa: S608 (constant name)
    return dict(conn.execute(query).fetchall())


def _run(conn: psycopg.Connection, group: list, *, with_bootstrap: bool) -> None:
    """One transaction: (optionally the tracking table), then each file and its tracking row."""
    with conn.transaction():
        if with_bootstrap:
            conn.execute(BOOTSTRAP)
        for m in group:
            conn.execute(m.sql)
            conn.execute(
                f"insert into {TRACKING_TABLE} (version, name, filename, checksum)"  # noqa: S608
                " values (%s, %s, %s, %s)",
                (m.version, m.name, m.filename, m.checksum),
            )


def main(project_ref: str, *, apply: bool, single_transaction: bool = False) -> int:
    migrations = discover_migrations()
    with connect(project_ref, read_only=not apply) as conn:
        if apply and not single_transaction:
            conn.execute(BOOTSTRAP)
            conn.commit()
        try:
            steps = plan(migrations, recorded_checksums(conn))
        except ValueError as exc:
            print(f"refused: {exc}")
            return 1
        mode = "single transaction" if single_transaction else "one transaction per file"
        print(f"{'APPLY (' + mode + ')' if apply else 'DRY RUN'} against project {project_ref}")
        for m, status in steps:
            print(f"  {m.version}  {m.filename:<45} sha256={m.checksum}  [{status}]")
        if not apply:
            print("nothing written. Re-run with --apply to apply the pending files.")
            return 0
        conn.commit()  # end the read's implicit transaction, so each group below is a real one
        pending = [m for m, status in steps if status == "pending"]
        groups = [pending] if single_transaction else [[m] for m in pending]
        for group in groups:
            try:
                _run(conn, group, with_bootstrap=single_transaction)
            except psycopg.Error as exc:
                names = ", ".join(m.filename for m in group)
                print(
                    f"FAILED while applying {names}: {type(exc).__name__} sqlstate={exc.sqlstate}"
                )
                print(f"  {exc.diag.message_primary}")
                if single_transaction:
                    print("  everything was rolled back; the project is unchanged.")
                else:
                    print("  this file was rolled back; earlier files stay applied and recorded.")
                return 1
            print(f"applied {', '.join(m.filename for m in group)}")
    return 0


if __name__ == "__main__":
    args = sys.argv[1:]
    flags = {"--apply", "--single-transaction"}
    if (
        not args
        or not set(args[1:]) <= flags
        or ("--single-transaction" in args and "--apply" not in args)
    ):
        sys.exit("usage: python -m scripts.db_apply <project_ref> [--apply [--single-transaction]]")
    sys.exit(
        main(args[0], apply="--apply" in args, single_transaction="--single-transaction" in args)
    )
