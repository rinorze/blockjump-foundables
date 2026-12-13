"""One local database per environment. Serialised mutations, parallel snapshot reads."""

import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from fastapi import HTTPException

from . import settings

MODE, ENV = settings.MODE, settings.ENV
PATH = os.getenv("DB_PATH", f"reconcile-{ENV}-{MODE}.sqlite")
if ENV in ("pilot", "review", "staging", "production") and MODE != "live":
    raise RuntimeError(ENV + " needs a live registry")

# PostgreSQL when DATABASE_URL is a postgres URL (mandatory in staging and production, see
# settings.problems). Tests may flip USE_PG. SQLite stays the local and test default.
USE_PG = os.getenv("DATABASE_URL", "").startswith(("postgresql://", "postgres://"))
if USE_PG:
    from . import pg
    IntegrityError = pg.IntegrityError
else:
    IntegrityError = sqlite3.IntegrityError


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def need(ok, detail="forbidden", status=403):
    if not ok:
        raise HTTPException(status, detail)


@contextmanager
def connect(write=False):
    """Yield a connection. SQLite: sqlite3 with dict rows. PostgreSQL: core.pg.Conn, same API."""
    if USE_PG:
        from . import pg

        with pg.connect(PATH, write) as conn:
            yield conn
        return
    # FastAPI may run a dependency and its endpoint on different pool threads.
    # Each connection still serves one request at a time, so the check is relaxed.
    db = sqlite3.connect(PATH, timeout=45, check_same_thread=False)
    db.row_factory = lambda cur, row: dict(zip([x[0] for x in cur.description], row))
    db.execute("PRAGMA foreign_keys=ON")
    try:
        with db:
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield db
    finally:
        db.close()


def one(db, q, *params):
    return db.execute(q, params).fetchone()


def many(db, q, *params):
    return db.execute(q, params).fetchall()


def set_actor(conn, uid):
    """Bind the transaction to the authenticated user: row-level security keys on it (PostgreSQL).
    A no-op on SQLite, where isolation is enforced only in application code."""
    if USE_PG:
        conn.set_actor(uid)


def open_verification(conn, public_id):
    """Public verification door (PostgreSQL): read access to this one credential for this
    transaction. A no-op on SQLite. Call before core.credentials.verify()."""
    if USE_PG:
        conn.execute("SELECT open_verification(?) AS cid", (public_id,)).fetchone()


def system():
    """Context manager for background workers (anchoring, notification delivery) on PostgreSQL."""
    from contextlib import nullcontext

    if USE_PG:
        from . import pg

        return pg.system()
    return nullcontext()


def migrate():
    if USE_PG:
        from . import credentials, pg

        return pg.migrate(PATH, ENV, MODE, credentials.load_catalog)
    if Path(PATH).resolve() == Path("foundables.sqlite").resolve():
        raise RuntimeError(
            "The original JetaLink database is read-only for this version"
        )
    with connect(True) as db:
        for script in [
            "002_pilot.sql",
            "003_delivery.sql",
            "004_documents.sql",
            "005_accounts.sql",
            "006_credentials.sql",
            "007_hardening.sql",
        ]:
            db.executescript(
                (Path("migrations") / script).read_text(encoding="utf-8-sig")
            )
        db.execute("BEGIN IMMEDIATE")
        from . import credentials

        credentials.load_catalog(db)
        tag = f"{ENV}-{MODE}"
        if not one(db, "SELECT * FROM config"):
            db.execute("INSERT INTO config VALUES(?)", (tag,))
        if not one(db, "SELECT * FROM config WHERE mode=?", tag):
            raise RuntimeError("Database environment mismatch")
        db.commit()
        db.execute("PRAGMA journal_mode=WAL")
