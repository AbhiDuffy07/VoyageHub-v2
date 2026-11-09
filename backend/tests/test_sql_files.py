import re

import pytest

from scripts.sql_files import (
    SUPABASE_DIR,
    Migration,
    checksum,
    discover_migrations,
    forbid_transaction_control,
    plan,
)

RLS_TEST = SUPABASE_DIR / "tests" / "rls_test.sql"


def _migration(version: str, sql: str = "select 1;") -> Migration:
    return Migration(version, "n", f"{version}_n.sql", sql, checksum(sql))


def test_the_seven_migrations_are_found_in_order_with_cli_style_names():
    found = discover_migrations()
    assert [m.version for m in found] == sorted({m.version for m in found})
    assert len(found) == 7
    assert all(re.fullmatch(r"\d{14}", m.version) for m in found)


def test_checksum_ignores_windows_line_endings():
    assert checksum("select 1;\r\nselect 2;\r\n") == checksum("select 1;\nselect 2;\n")


def test_checksum_changes_when_the_sql_changes():
    assert checksum("select 1;") != checksum("select 2;")


@pytest.mark.parametrize("sql", ["begin;", "  COMMIT ;", "rollback;", "start transaction;"])
def test_transaction_control_is_refused(sql):
    with pytest.raises(ValueError):
        forbid_transaction_control(f"select 1;\n{sql}\nselect 2;", "x.sql")


def test_plpgsql_begin_and_savepoints_are_allowed():
    forbid_transaction_control(
        "create function f() returns void as $$\nbegin\n null;\nend;\n$$;", "x"
    )
    forbid_transaction_control("savepoint blk;\nrelease savepoint blk;", "x")


def test_no_real_migration_or_the_rls_test_controls_transactions():
    for m in discover_migrations():
        forbid_transaction_control(m.sql, m.filename)
    forbid_transaction_control(RLS_TEST.read_text(encoding="utf-8"), RLS_TEST.name)


def test_every_role_switch_in_the_rls_test_is_followed_by_an_enforcement_check():
    lines = RLS_TEST.read_text(encoding="utf-8").splitlines()
    switches = [
        i for i, line in enumerate(lines) if re.match(r"\s*set (local )?(role|session)", line)
    ]
    assert switches
    for i in switches:
        assert "test.assert_enforcing(" in lines[i + 1], (
            f"line {i + 1}: no assert_enforcing after role switch"
        )


def test_plan_marks_recorded_files_as_applied_and_the_rest_as_pending():
    a, b = _migration("20260101000001"), _migration("20260101000002")
    assert plan([a, b], {a.version: a.checksum}) == [(a, "applied"), (b, "pending")]


def test_plan_refuses_a_file_changed_after_it_was_applied():
    a = _migration("20260101000001")
    with pytest.raises(ValueError, match="changed"):
        plan([a], {a.version: "0" * 64})


def test_plan_refuses_a_recorded_migration_whose_file_is_missing():
    with pytest.raises(ValueError, match="missing"):
        plan([], {"20260101000001": "0" * 64})


def test_plan_refuses_a_new_file_older_than_an_applied_one():
    old, new = _migration("20260101000001"), _migration("20260101000002")
    with pytest.raises(ValueError, match="order"):
        plan([old, new], {new.version: new.checksum})


def test_tracking_table_is_closed_to_every_client_role():
    from scripts.db_apply import BOOTSTRAP

    revokes = [line for line in BOOTSTRAP.splitlines() if line.startswith("revoke all")]
    assert len(revokes) == 2  # the schema and the table
    for line in revokes:
        for role in ("public", "anon", "authenticated", "service_role"):
            assert role in line
