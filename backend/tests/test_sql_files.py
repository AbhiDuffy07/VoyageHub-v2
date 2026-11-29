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


# Applied to the dev project: 1–8 on 2026-11-09, 9 confirmed by the owner on 2026-11-10,
# 10 on 2026-11-26, 11 on 2026-11-27, 12 on 2026-11-29. Applied files are frozen: change them
# only with a new migration
# (db_apply would refuse a changed file anyway; this catches it before then).
FROZEN_CHECKSUMS = {
    "20261109120100": "a2969bbb9551d5be356179ab06b14555eddab8386be798f0b2535625358eb7c0",
    "20261109120200": "8751bb126965aa4ca3a4a2ee4070370f8224935104cbe526a5a481d50dea3a5e",
    "20261109120300": "990f257d438445da8d8a5f97ac1577918ff33da1f80a026f7c580ecb7c2465a6",
    "20261109120400": "30268b947fe7bd9043d3be457839a7fd48bce5580026a50ad4cb3373b7f12a0b",
    "20261109120500": "2635b5a7535c07f2513aeaf3eda41a7dd5400546593a444ffd35a0862b012e49",
    "20261109120600": "cdd2be668efff4bb8425ce503ac3cd51133d29d46e6a79585dc24488f5514a18",
    "20261109120700": "4544aa9ccab4040820cef2d519263fb601018501ddfbc51fe537f650c6a4af8b",
    "20261109150000": "6cac25056efb38e21128a26cfeb32bf1e74056470f4173e07e3480c7dfff93e3",
    "20261109180000": "f23cadd1f6b4fa6b8eba72bfebc0588a8471677fa29e7efb1bfe66b5669bbbff",
    "20261124120000": "1b485e9a8cf28c26a50a04746ff53bc49f25dfe1c9987ab948cfe7a0a53e503d",
    "20261126120000": "ce86cf9ba7e3a24206504447efeb2d8d7a2189cf8edb30511f7c8ed873d08c45",
    "20261129120000": "cc7119b77ed51811077bd51c9ff60298f16d5ad63ad83b5e2c527aedcd6a0c8a",
}


def test_migrations_are_in_order_with_cli_style_names():
    found = discover_migrations()
    versions = [m.version for m in found]
    assert versions == sorted(set(versions))
    assert len(found) >= len(FROZEN_CHECKSUMS)
    assert all(re.fullmatch(r"\d{14}", v) for v in versions)


def test_applied_migrations_have_not_been_edited():
    by_version = {m.version: m.checksum for m in discover_migrations()}
    for version, expected in FROZEN_CHECKSUMS.items():
        assert by_version[version] == expected, f"{version} was edited after it was applied"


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
