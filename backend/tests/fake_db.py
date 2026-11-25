"""A recording stand-in for app.db.Database: no real connection, every statement kept."""

from contextlib import contextmanager


class FakeCursor:
    def __init__(self, rows=(), rowcount=0):
        self._rows = list(rows)
        self.rowcount = rowcount

    def fetchall(self):
        return list(self._rows)

    def fetchone(self):
        return self._rows[0] if self._rows else None


class RecordingConn:
    """`results` is a queue of FakeCursor answers for execute() calls, in order."""

    def __init__(self, log, results):
        self.log = log
        self._results = results

    def execute(self, sql, params=None):
        self.log.append(("execute", sql, params))
        return self._results.pop(0) if self._results else FakeCursor()

    @contextmanager
    def cursor(self):
        yield self

    def executemany(self, sql, params_seq):
        self.log.append(("executemany", sql, list(params_seq)))


class FakeDatabase:
    def __init__(self, *results, fail_on=None):
        self.log: list[tuple] = []
        self.users: list = []
        self.results = list(results)
        self.committed = 0
        self.rolled_back = 0
        self.fail_on = fail_on  # a SQL fragment: that statement raises

    @contextmanager
    def as_user(self, user):
        self.users.append(user)
        conn = RecordingConn(self.log, self.results)
        if self.fail_on is not None:
            original = conn.executemany

            def failing(sql, params_seq):
                original(sql, params_seq)
                if self.fail_on in sql:
                    raise RuntimeError("boom")

            conn.executemany = failing
        try:
            yield conn
        except BaseException:
            self.rolled_back += 1
            raise
        self.committed += 1

    def statements(self):
        return [entry[1] for entry in self.log]
