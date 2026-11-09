"""Run supabase/tests/rls_test.sql against the project, inside one transaction that is ALWAYS
rolled back, so the test users and catalogue rows it creates never stay in the database.

Usage (from backend/): .venv\\Scripts\\python -m scripts.db_rls_test <project_ref>
Refuses unless every migration is applied and the project has no users (the test counts rows).
"""

import sys

import psycopg

from scripts.connection import connect
from scripts.db_apply import recorded_checksums
from scripts.sql_files import SUPABASE_DIR, discover_migrations, forbid_transaction_control, plan

RLS_TEST = SUPABASE_DIR / "tests" / "rls_test.sql"


def main(project_ref: str) -> int:
    sql = RLS_TEST.read_text(encoding="utf-8")
    forbid_transaction_control(sql, RLS_TEST.name)
    with connect(project_ref, read_only=False) as conn:
        try:
            steps = plan(discover_migrations(), recorded_checksums(conn))
        except ValueError as exc:
            print(f"refused: {exc}")
            return 1
        if any(status == "pending" for _, status in steps):
            print("refused: some migrations are not applied yet (run db_apply --apply first)")
            return 1
        if conn.execute("select count(*) from auth.users").fetchone()[0] != 0:
            print("refused: the project already has users; the test needs an empty project")
            return 1
        conn.rollback()
        conn.add_notice_handler(lambda diag: print(f"  {diag.message_primary}"))
        result = 0
        try:
            conn.execute(sql)
            print("ALL RLS CHECKS PASSED")
        except psycopg.Error as exc:
            print(f"{type(exc).__name__} sqlstate={exc.sqlstate}: {exc.diag.message_primary}")
            result = 1
        finally:
            conn.rollback()
        left = conn.execute(
            "select to_regnamespace('test') is not null, (select count(*) from auth.users),"
            " (select count(*) from public.destinations)"
        ).fetchone()
        print(
            f"after rollback: test schema left={left[0]}, users={left[1]}, destinations={left[2]}"
        )
        conn.rollback()
        return result if left == (False, 0, 0) else 1


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python -m scripts.db_rls_test <project_ref>")
    sys.exit(main(sys.argv[1]))
