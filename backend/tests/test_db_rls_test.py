from scripts.db_rls_test import row_counts
from tests.fake_db import FakeCursor


class ScriptedConn:
    """Answers by SQL fragment, like a project whose public tables may or may not exist."""

    def __init__(self, *, destinations_exist: bool, users: int = 0, destinations: int = 0):
        self.log: list[str] = []
        self._answers = {
            "auth.users": users,
            "to_regclass": destinations_exist,
            "public.destinations": destinations,
        }

    def execute(self, sql, params=None):
        self.log.append(sql)
        for fragment, answer in self._answers.items():
            if fragment in sql:
                return FakeCursor([(answer,)])
        raise AssertionError(f"unexpected SQL: {sql}")


def test_row_counts_on_an_empty_project_where_the_tables_were_rolled_back():
    conn = ScriptedConn(destinations_exist=False)
    assert row_counts(conn) == (0, 0)
    assert not any("count(*) from public.destinations" in s for s in conn.log)


def test_row_counts_reads_both_tables_when_they_exist():
    conn = ScriptedConn(destinations_exist=True, users=3, destinations=7)
    assert row_counts(conn) == (3, 7)
