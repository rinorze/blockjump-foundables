"""One local database per environment. Serialised mutations, parallel snapshot reads."""

import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from fastapi import HTTPException

MODE = os.environ.get("REGISTRY_MODE", "demo")
ENV = os.environ.get("APP_ENV", "local")
if MODE not in {"demo", "live"} or ENV not in {"local", "pilot", "test", "review"}:
    raise RuntimeError("Invalid environment")
PATH = os.getenv("DB_PATH", f"reconcile-{ENV}-{MODE}.sqlite")
if ENV in ("pilot", "review") and MODE != "live":
    raise RuntimeError("Pilot needs a live registry")


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def need(ok, detail="forbidden", status=403):
    if not ok:
        raise HTTPException(status, detail)


@contextmanager
def connect(write=False):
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


def migrate():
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
