"""Run supabase/tests/rls_test.sql against the project, inside one transaction that is ALWAYS
rolled back, so the test users and catalogue rows it creates never stay in the database.

Usage (from backend/): .venv\\Scripts\\python -m scripts.db_rls_test <project_ref> [--rehearse]
Without --rehearse it refuses unless every migration is applied. With --rehearse, pending
migrations are applied INSIDE the same rolled-back transaction first, so a new migration and the
test can be tried together while the project stays unchanged (checked by a schema fingerprint).
Either way it refuses if the project has users (the test counts rows).
"""

import sys

import psycopg

from scripts.connection import connect
from scripts.db_apply import recorded_checksums
from scripts.sql_files import SUPABASE_DIR, discover_migrations, forbid_transaction_control, plan

RLS_TEST = SUPABASE_DIR / "tests" / "rls_test.sql"

# One hash over every table, view, column, policy, function and schema we own, so "the project is
# unchanged after the rollback" is checked, not assumed.
FINGERPRINT = """
select md5(string_agg(x, ',' order by x)) from (
  select 'c:' || n.nspname || '.' || c.relname || ':' || c.relkind::text as x
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private', 'migration_tracking', 'test')
  union all
  select 'col:' || c.relname || '.' || a.attname
    from pg_attribute a join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and a.attnum > 0 and not a.attisdropped
  union all select 'pol:' || polrelid::regclass || ':' || polname from pg_policy
  union all
  select 'fn:' || n.nspname || '.' || p.proname || '(' || p.proargtypes::text || ')'
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private', 'test')
  union all select 'ns:' || nspname from pg_namespace where nspname in ('private', 'test')
  union all select 'idx:' || indexname from pg_indexes where schemaname = 'public'
) t
"""


def row_counts(conn: psycopg.Connection) -> tuple[int, int]:
    """(users, destinations). A rehearsal on an empty project rolls the tables back too, so
    public.destinations may not exist afterwards: that counts as 0 rows, not as an error."""
    users = conn.execute("select count(*) from auth.users").fetchone()[0]
    has_destinations = conn.execute("select to_regclass('public.destinations') is not null")
    if not has_destinations.fetchone()[0]:
        return users, 0
    return users, conn.execute("select count(*) from public.destinations").fetchone()[0]


def main(project_ref: str, *, rehearse: bool = False) -> int:
    sql = RLS_TEST.read_text(encoding="utf-8")
    forbid_transaction_control(sql, RLS_TEST.name)
    with connect(project_ref, read_only=False) as conn:
        try:
            before_recorded = recorded_checksums(conn)
            steps = plan(discover_migrations(), before_recorded)
        except ValueError as exc:
            print(f"refused: {exc}")
            return 1
        pending = [m for m, status in steps if status == "pending"]
        if pending and not rehearse:
            print("refused: some migrations are not applied yet (run db_apply --apply first)")
            return 1
        if row_counts(conn)[0] != 0:
            print("refused: the project already has users; the test needs an empty project")
            return 1
        before = conn.execute(FINGERPRINT).fetchone()[0]
        conn.rollback()
        conn.add_notice_handler(lambda diag: print(f"  {diag.message_primary}"))
        result = 0
        try:
            for m in pending:  # only reached with --rehearse
                conn.execute(m.sql)
                print(f"rehearsal: ran {m.filename} (will be rolled back)")
            conn.execute(sql)
            print("ALL RLS CHECKS PASSED")
        except psycopg.Error as exc:
            print(f"{type(exc).__name__} sqlstate={exc.sqlstate}: {exc.diag.message_primary}")
            result = 1
        finally:
            conn.rollback()
        users, destinations = row_counts(conn)
        unchanged = (
            conn.execute(FINGERPRINT).fetchone()[0] == before
            and recorded_checksums(conn) == before_recorded
            and (users, destinations) == (0, 0)
        )
        conn.rollback()
        print(
            f"after rollback: schema fingerprint unchanged and nothing recorded, users={users}, "
            f"destinations={destinations}: {unchanged}"
        )
        return result if unchanged else 1


if __name__ == "__main__":
    args = sys.argv[1:]
    if len(args) not in (1, 2) or (len(args) == 2 and args[1] != "--rehearse"):
        sys.exit("usage: python -m scripts.db_rls_test <project_ref> [--rehearse]")
    sys.exit(main(args[0], rehearse=len(args) == 2))
