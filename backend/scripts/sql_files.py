"""Finding, checksumming and checking the SQL files that the scripts run."""

import hashlib
import re
from dataclasses import dataclass
from pathlib import Path

SUPABASE_DIR = Path(__file__).resolve().parents[2] / "supabase"
_FILE_NAME = re.compile(r"^(\d{14})_([a-z0-9_]+)\.sql$")  # the Supabase CLI format
# Only statements ending in ";" count, so PL/pgSQL's own `begin` / `end;` are not matched.
_TRANSACTION_CONTROL = re.compile(
    r"^\s*(begin|commit|rollback|abort|start\s+transaction)(\s+(work|transaction))?\s*;",
    re.IGNORECASE | re.MULTILINE,
)


@dataclass(frozen=True)
class Migration:
    version: str
    name: str
    filename: str
    sql: str
    checksum: str


def checksum(sql: str) -> str:
    """SHA-256 of the text with LF line endings, so Windows and Linux checkouts agree."""
    return hashlib.sha256(sql.replace("\r\n", "\n").encode("utf-8")).hexdigest()


def forbid_transaction_control(sql: str, label: str) -> None:
    """The scripts own the transaction (so a failure or rollback is complete); files must not."""
    found = _TRANSACTION_CONTROL.search(sql)
    if found:
        raise ValueError(f"{label}: contains transaction control ({found.group().strip()})")


def discover_migrations(directory: Path = SUPABASE_DIR / "migrations") -> list[Migration]:
    migrations = []
    for path in sorted(directory.glob("*.sql")):
        match = _FILE_NAME.match(path.name)
        if match is None:
            raise ValueError(f"{path.name}: not in the <14-digit timestamp>_name.sql format")
        sql = path.read_text(encoding="utf-8")
        forbid_transaction_control(sql, path.name)
        migrations.append(Migration(match[1], match[2], path.name, sql, checksum(sql)))
    return migrations


def plan(migrations: list[Migration], recorded: dict[str, str]) -> list[tuple[Migration, str]]:
    """Pair each file with 'applied' or 'pending'. Refuses anything that could corrupt history."""
    on_disk = {m.version for m in migrations}
    for version in recorded:
        if version not in on_disk:
            raise ValueError(f"{version} is recorded as applied but its file is missing")
    newest_applied = max(recorded, default="")
    result = []
    for m in migrations:
        if m.version in recorded:
            if recorded[m.version] != m.checksum:
                raise ValueError(f"{m.filename} changed after it was applied; add a new migration")
            result.append((m, "applied"))
        elif m.version < newest_applied:
            raise ValueError(f"{m.filename} is older than an applied migration (out of order)")
        else:
            result.append((m, "pending"))
    return result
