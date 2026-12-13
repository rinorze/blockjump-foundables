"""Copy a JetaLink SQLite database into PostgreSQL, preserving ids and the hash-chain rows.

    APP_ENV=local REGISTRY_MODE=demo python scripts/sqlite_to_pg.py \\
        --sqlite reconcile-local-demo.sqlite --pg postgresql://owner:***@host/db [--schema jetalink] [--reset]

Uses the OWNER connection (it creates the schema, runs migrations/pg and bypasses row-level security).
Steps: migrate an empty schema; copy every table in foreign-key order with the original primary keys;
reset identity sequences; verify row counts, per-table content digests and both audit hash chains
(credentials.audit_check on SQLite and on PostgreSQL must give identical heads and be intact).
Exit status 0 only if everything matches. Fictional demo data is expected; nothing here is secret.
"""

import argparse
import hashlib
import json
import os
import sqlite3
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)  # core.credentials loads profiles/ relative to the project

SKIP = {"schema_migrations", "jl_private", "sqlite_sequence"}


def sqlite_rows(src, table, cols, order):
    q = f'SELECT {",".join(chr(34) + c + chr(34) for c in cols)} FROM "{table}" ORDER BY {order}'
    return src.execute(q).fetchall()


def digest(rows):
    h = hashlib.sha256()
    for r in rows:
        h.update(json.dumps([None if v is None else (float(v) if isinstance(v, float) else v) for v in r], sort_keys=True, default=str).encode())
        h.update(b"\n")
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--sqlite", required=True)
    ap.add_argument("--pg", default=os.environ.get("DATABASE_ADMIN_URL") or os.environ.get("DATABASE_URL"))
    ap.add_argument("--schema", default=os.environ.get("JL_PG_SCHEMA", "jetalink"))
    ap.add_argument("--reset", action="store_true", help="drop the target schema first")
    a = ap.parse_args()
    if not a.pg:
        sys.exit("--pg (or DATABASE_ADMIN_URL) is required")
    os.environ["DATABASE_URL"] = a.pg
    os.environ["DATABASE_ADMIN_URL"] = a.pg
    os.environ["JL_PG_SCHEMA"] = a.schema
    os.environ.pop("JL_PG_SCHEMA_FROM_PATH", None)
    from core import db, pg, credentials as cr

    started = time.time()
    src = sqlite3.connect(f"file:{Path(a.sqlite).resolve().as_posix()}?mode=ro", uri=True)
    src.row_factory = None
    tag = (src.execute("SELECT mode FROM config").fetchone() or ["local-demo"])[0]
    env, _, mode = tag.partition("-")

    import psycopg

    if a.reset:
        with psycopg.connect(a.pg, autocommit=True) as raw:
            raw.execute(f'DROP SCHEMA IF EXISTS "{a.schema}" CASCADE')
    pg.migrate("target", env, mode, lambda c: None)  # schema + tables, no catalog: it is copied
    report = {"sqlite": str(a.sqlite), "schema": a.schema, "tables": {}}
    with psycopg.connect(a.pg, options=f"-c search_path={a.schema},public") as raw:
        raw.execute("SELECT pg_advisory_xact_lock(hashtext('jetalink:' || current_schema()))")
        raw.execute("DELETE FROM config")  # migrate wrote this schema's own tag; the source's is copied below
        existing = {r[0] for r in raw.execute(
            "SELECT table_name FROM information_schema.tables WHERE table_schema=current_schema() AND table_type='BASE TABLE'")}
        for t in sorted(existing - SKIP):
            if raw.execute(f'SELECT 1 FROM "{t}" LIMIT 1').fetchone():
                sys.exit(f"target table {t} is not empty: use --reset on a throw-away schema")
        deps = {t: set() for t in existing - SKIP}
        selfref = {}
        for child, parent, col in raw.execute(
            """SELECT c.conrelid::regclass::text, c.confrelid::regclass::text, a.attname
            FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
            JOIN pg_namespace n ON n.oid=c.connamespace WHERE c.contype='f' AND n.nspname=current_schema()"""
        ).fetchall():
            child, parent = child.split(".")[-1].strip('"'), parent.split(".")[-1].strip('"')
            if child == parent:
                selfref.setdefault(child, []).append(col)
            elif child in deps:
                deps[child].add(parent)
        order, done = [], set()
        while len(done) < len(deps):
            ready = sorted(t for t in deps if t not in done and deps[t] <= done)
            if not ready:
                sys.exit("foreign-key cycle: " + ", ".join(sorted(set(deps) - done)))
            order += ready
            done |= set(ready)
        src_tables = {r[0] for r in src.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        for t in order:
            cols = [r[0] for r in raw.execute(
                "SELECT column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=%s ORDER BY ordinal_position", (t,))]
            if t not in src_tables:
                report["tables"][t] = {"sqlite": None, "pg": 0, "note": "table absent in SQLite source"}
                continue
            scols = [r[1] for r in src.execute(f'PRAGMA table_info("{t}")')]
            use = [c for c in cols if c in scols]
            pk = [r[0] for r in raw.execute(
                """SELECT a.attname FROM pg_index i JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=ANY(i.indkey)
                WHERE i.indrelid=%s::regclass AND i.indisprimary ORDER BY array_position(i.indkey::int2[],a.attnum)""", (f'"{a.schema}"."{t}"',))]
            order_by = ",".join(f'"{c}"' for c in (pk or use))
            rows = sqlite_rows(src, t, use, order_by)
            sc = selfref.get(t, [])
            qcols = ",".join(f'"{c}"' for c in use)
            marks = ",".join(["%s"] * len(use))
            deferred = []
            if sc:
                idx = [use.index(c) for c in sc]
                deferred = [(r[use.index("id")], {c: r[i] for c, i in zip(sc, idx)}) for r in rows]
                rows = [tuple(None if i in idx else v for i, v in enumerate(r)) for r in rows]
            with raw.cursor() as cur:
                cur.executemany(f'INSERT INTO "{t}"({qcols}) VALUES({marks})', rows)
                for rid, parents in deferred:
                    for c, v in parents.items():
                        if v is not None:
                            cur.execute(f'UPDATE "{t}" SET "{c}"=%s WHERE id=%s', (v, rid))
            if "id" in use and t in {r[0] for r in raw.execute(
                "SELECT table_name FROM information_schema.columns WHERE table_schema=current_schema() AND column_name='id' AND is_identity='YES'")}:
                raw.execute(f"""SELECT setval(pg_get_serial_sequence(%s,'id'), coalesce((SELECT max(id) FROM "{t}"),0)+1, false)""", (f'"{a.schema}"."{t}"',))
            report["tables"][t] = {"sqlite": len(rows)}
        raw.commit()
        # ---- verification
        bad = []
        for t in order:
            if t not in src_tables:
                continue
            cols = [r[0] for r in raw.execute(
                "SELECT column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=%s ORDER BY ordinal_position", (t,))]
            scols = [r[1] for r in src.execute(f'PRAGMA table_info("{t}")')]
            use = [c for c in cols if c in scols]
            pk = [r[0] for r in raw.execute(
                """SELECT a.attname FROM pg_index i JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=ANY(i.indkey)
                WHERE i.indrelid=%s::regclass AND i.indisprimary ORDER BY array_position(i.indkey::int2[],a.attnum)""", (f'"{a.schema}"."{t}"',))]
            order_by = ",".join(f'"{c}"' for c in (pk or use))
            q = f'SELECT {",".join(chr(34) + c + chr(34) for c in use)} FROM "{t}" ORDER BY {order_by}'
            ps, pr = sqlite_rows(src, t, use, order_by), raw.execute(q).fetchall()
            entry = report["tables"][t]
            entry.update(sqlite=len(ps), pg=len(pr), match=len(ps) == len(pr) and digest(ps) == digest(pr))
            if not entry["match"]:
                bad.append(t)
    # ---- audit chains: SQLite as the source of truth, then PostgreSQL through the application wrapper
    sconn = sqlite3.connect(f"file:{Path(a.sqlite).resolve().as_posix()}?mode=ro", uri=True)
    sconn.row_factory = lambda cur, row: dict(zip([x[0] for x in cur.description], row))
    chains = {"sqlite": cr.audit_check(sconn)}
    with pg.connect("target", admin=True) as c:
        chains["postgres"] = cr.audit_check(c)
    report["audit"] = chains
    report["chains_equal"] = chains["sqlite"] == chains["postgres"]
    report["chains_intact"] = all(v["intact"] for v in chains["postgres"].values())
    report["seconds"] = round(time.time() - started, 2)
    report["ok"] = not bad and report["chains_equal"] and report["chains_intact"]
    report["mismatched_tables"] = bad
    print(json.dumps(report, indent=2, default=str))
    sys.exit(0 if report["ok"] else 1)


if __name__ == "__main__":
    main()
