"""PostgreSQL backend. Selected by core.db when DATABASE_URL is a postgres URL.

The application is written against a small SQLite-flavoured API (``?`` placeholders,
``cursor.lastrowid``, ``INSERT OR IGNORE``, dict rows, ``connect(write)``). This module keeps that
API unchanged and translates it, so no call site needs to know which database it talks to.

Translation (see ``translate``): ``?`` to ``%s``; the SQL word ``user`` to the quoted column
"user"; ``INSERT OR IGNORE`` to ``ON CONFLICT DO NOTHING``; ``INSERT OR REPLACE`` to
``ON CONFLICT (pk) DO UPDATE``; ``lastrowid`` via an appended ``RETURNING id``.
Parameters are bound client-side (``ClientCursor``) so ``? IS NULL`` needs no casts.

Writes are serialised with ``pg_advisory_xact_lock`` (the hash chains need one writer at a time,
exactly like SQLite's BEGIN IMMEDIATE). Reads use REPEATABLE READ snapshots.

Tenant isolation: see migrations/pg/008_rls.sql and docs/PostgreSQL.md. ``set_actor`` binds the
transaction to a user; row-level security does the rest.
"""

import contextvars
import hashlib
import os
import re
import sqlite3
import threading
from contextlib import contextmanager
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

import psycopg
from psycopg import errors as pgerr, sql as pgsql
from psycopg.conninfo import conninfo_to_dict, make_conninfo
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

MIGRATIONS = Path(__file__).resolve().parent.parent / "migrations" / "pg"
ORDER = [
    "002_pilot.sql", "003_delivery.sql", "004_documents.sql", "005_accounts.sql",
    "006_credentials.sql", "007_hardening.sql", "008_rls.sql",
]
DEFAULT_SCHEMA = "jetalink"
# Callable by the app and worker roles. Not listed on purpose: ctx_sig (would mint signatures),
# set_system (worker only, granted separately).
POLICY_FUNCTIONS = [
    "set_actor(bigint)", "actor()", "open_verification(text)", "vscope()", "is_system()", "is_platform()",
    "my_person()", "my_institutions()", "receiving_institutions()", "owns_credential(bigint)",
    "holds_credential(bigint)", "shared_credentials()", "inbound_share(bigint)", "share_in_scope(bigint)",
    "share_is_mine(bigint)", "reliance_credential_owned(bigint)", "reliance_relying(bigint)",
]
_actor_default = contextvars.ContextVar("jl_actor", default=None)
_system = contextvars.ContextVar("jl_system", default=False)


def is_postgres_url(url):
    return bool(url) and url.startswith(("postgresql://", "postgres://"))


class IntegrityError(sqlite3.IntegrityError, psycopg.IntegrityError):
    """Raised for constraint violations. Also a sqlite3.IntegrityError, so the existing
    ``@app.exception_handler(sqlite3.IntegrityError)`` keeps answering 409 on PostgreSQL."""


# ------------------------------------------------------------------ SQL translation

_TOKEN = re.compile(r"""('(?:[^']|'')*')|("(?:[^"]|"")*")|(--[^\n]*)|(/\*.*?\*/)""", re.S)
_USER = re.compile(r"\buser\b", re.I)


def _code(chunk):
    chunk = chunk.replace("%", "%%").replace("?", "%s")
    return _USER.sub('"user"', chunk)


@lru_cache(maxsize=2048)
def translate(query):
    """SQLite-flavoured statement to PostgreSQL text. Returns (sql, kind, table)."""
    out, pos = [], 0
    for m in _TOKEN.finditer(query):
        out.append(_code(query[pos:m.start()]))
        out.append(m.group(0).replace("%", "%%"))
        pos = m.end()
    out.append(_code(query[pos:]))
    text = "".join(out).strip().rstrip(";").strip()
    head = text[:12].upper()
    kind = "other"
    table = None
    if head.startswith("INSERT"):
        kind = "insert"
        mode = None
        m = re.match(r"INSERT\s+OR\s+(IGNORE|REPLACE)\s+INTO", text, re.I)
        if m:
            mode = m.group(1).upper()
            text = "INSERT INTO" + text[m.end():]
        t = re.match(r'INSERT\s+INTO\s+"?(\w+)"?', text, re.I)
        table = t.group(1).lower() if t else None
        if mode == "IGNORE":
            text += " ON CONFLICT DO NOTHING"
        elif mode == "REPLACE":
            kind = "replace"
    elif head.startswith(("UPDATE", "DELETE")):
        kind = "write"
    elif head.startswith("PRAGMA") or re.match(r"BEGIN\b", text, re.I):
        kind = "noop"
    return text, kind, table


class _Catalog:
    """Table metadata for one schema: which tables have an ``id`` column, primary keys, columns."""

    def __init__(self, conn):
        self.ids, self.pk, self.cols = set(), {}, {}
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """SELECT table_name,column_name FROM information_schema.columns
                WHERE table_schema=current_schema() ORDER BY table_name,ordinal_position"""
            )
            for r in cur.fetchall():
                self.cols.setdefault(r["table_name"], []).append(r["column_name"])
                if r["column_name"] == "id":
                    self.ids.add(r["table_name"])
            cur.execute(
                """SELECT c.relname AS t, a.attname AS col FROM pg_index i
                JOIN pg_class c ON c.oid=i.indrelid JOIN pg_namespace n ON n.oid=c.relnamespace
                JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=ANY(i.indkey)
                WHERE i.indisprimary AND n.nspname=current_schema()
                ORDER BY array_position(i.indkey::int2[],a.attnum)"""
            )
            for r in cur.fetchall():
                self.pk.setdefault(r["t"], []).append(r["col"])


# ------------------------------------------------------------------ connection wrapper


def _param(v):
    return int(v) if isinstance(v, bool) else v


class Cursor:
    """The slice of sqlite3.Cursor the application uses."""

    def __init__(self, cur, lastrowid=None):
        self._cur, self.lastrowid = cur, lastrowid

    rowcount = property(lambda self: self._cur.rowcount)
    description = property(lambda self: self._cur.description)

    def fetchone(self):
        return self._cur.fetchone() if self._cur.description else None

    def fetchall(self):
        return self._cur.fetchall() if self._cur.description else []

    def fetchmany(self, n=1):
        return self._cur.fetchmany(n) if self._cur.description else []

    def __iter__(self):
        return iter(self.fetchall())


class Conn:
    """Stands in for the sqlite3 connection yielded by core.db.connect()."""

    def __init__(self, raw, write, schema, actor=None, system=False):
        self.raw, self.write, self.schema = raw, write, schema
        self.actor, self.system = actor, system
        self._started = False
        self._cat = None

    # -- transaction scaffolding
    def _begin(self):
        if self._started:
            return
        self._started = True
        if self.system:
            self.raw.execute("SELECT set_system()")
        elif self.actor is not None:
            self.raw.execute("SELECT set_actor(%s)", (self.actor,))
        if self.write:
            self._lock()

    def _lock(self):
        self.raw.execute("SELECT pg_advisory_xact_lock(hashtext('jetalink:'||current_schema()))")
        self._locked = True

    _locked = False

    def commit(self):
        self.raw.commit()
        self._started = self._locked = False

    def rollback(self):
        self.raw.rollback()
        self._started = self._locked = False

    def set_actor(self, uid):
        """Bind this transaction (and later ones on this connection) to a user."""
        self.actor = uid
        if self._started:
            self.raw.execute("SELECT set_actor(%s)", (uid,))

    def catalog(self):
        if self._cat is None:
            self._cat = _catalog(self.raw, self.schema)
        return self._cat

    # -- statements
    def execute(self, query, params=()):
        text, kind, table = translate(query)
        if kind == "noop":
            return Cursor(self.raw.cursor(row_factory=dict_row))
        self._begin()
        # SQLite stores True as 1. Columns here are INTEGER, but a boolean must stay boolean in a
        # WHERE clause (``WHERE ? OR org=?``), so only data-changing statements get the conversion.
        if kind != "other":
            params = tuple(_param(p) for p in params)
        else:
            params = tuple(params)
        if kind in ("insert", "write", "replace") and not self.write and not self._locked:
            self._lock()  # a write inside a read connection upgrades, like SQLite
        if kind == "replace":
            text = self._replace(text, table)
        last = None
        returning = False
        if kind in ("insert", "replace") and table in self.catalog().ids and not re.search(r"\bRETURNING\b", text, re.I):
            text += " RETURNING id"
            returning = True
        cur = self.raw.cursor(row_factory=dict_row)
        try:
            cur.execute(text, params)
        except pgerr.IntegrityError as error:
            cur.close()
            raise IntegrityError(str(error)) from error
        if returning:
            rows = cur.fetchall()
            last = rows[-1]["id"] if rows else None
        return Cursor(cur, last)

    def _replace(self, text, table):
        cat = self.catalog()
        pk = cat.pk.get(table) or []
        cols = cat.cols.get(table, [])
        m = re.match(r'INSERT INTO\s+"?\w+"?\s*\(([^)]*)\)', text, re.I)
        named = [c.strip().strip('"') for c in m.group(1).split(",")] if m else cols
        sets = ",".join(f'"{c}"=EXCLUDED."{c}"' for c in named if c not in pk)
        action = f"DO UPDATE SET {sets}" if sets else "DO NOTHING"
        return f"{text} ON CONFLICT ({','.join(pk)}) {action}"

    def executemany(self, query, seq):
        cur = None
        for params in seq:
            cur = self.execute(query, params)
        return cur

    def executescript(self, script):
        self._begin()
        self.raw.execute(script)

    def close(self):
        pass


_catalogs = {}
_catalog_lock = threading.Lock()


def _catalog(raw, schema):
    with _catalog_lock:
        found = _catalogs.get(schema)
    if found is None:
        found = _Catalog(raw)
        with _catalog_lock:
            _catalogs[schema] = found
    return found


def forget_catalog(schema=None):
    with _catalog_lock:
        _catalogs.pop(schema, None) if schema else _catalogs.clear()


# ------------------------------------------------------------------ pools and schema selection

_pools = {}
_pool_lock = threading.Lock()


def schema_for(path):
    """Production: one fixed schema. Tests (JL_PG_SCHEMA_FROM_PATH=1): one schema per DB_PATH."""
    if os.environ.get("JL_PG_SCHEMA_FROM_PATH") == "1":
        return "jlt_" + hashlib.sha1(str(path).encode()).hexdigest()[:12]
    schema = os.environ.get("JL_PG_SCHEMA", DEFAULT_SCHEMA)
    if not re.fullmatch(r"[a-z_][a-z0-9_]{0,40}", schema):
        raise RuntimeError("JL_PG_SCHEMA must be a simple lower-case identifier")
    return schema


def app_url():
    return os.environ["DATABASE_URL"]


def admin_url():
    """Owner role used only by migrations. Falls back to DATABASE_URL (no row-level security then)."""
    return os.environ.get("DATABASE_ADMIN_URL") or os.environ["DATABASE_URL"]


def worker_url():
    return os.environ.get("DATABASE_WORKER_URL")


def _pool(url, schema):
    key = (url, schema)
    with _pool_lock:
        pool = _pools.get(key)
        if pool is None:
            info = make_conninfo(url, options=f"-c search_path={schema},public", connect_timeout=15)
            pool = ConnectionPool(
                info,
                min_size=int(os.environ.get("JL_PG_POOL_MIN", "1")),
                max_size=int(os.environ.get("JL_PG_POOL_MAX", "10")),
                kwargs={"cursor_factory": psycopg.ClientCursor, "autocommit": False},
                open=True,
                timeout=45,
            )
            _pools[key] = pool
            # per-test schemas would otherwise leave two idle connections each: keep the newest few
            while len(_pools) > int(os.environ.get("JL_PG_MAX_POOLS", "8")):
                _pools.pop(next(iter(_pools))).close()
        else:
            _pools[key] = _pools.pop(key)  # most recently used goes last
        return pool


def close_pools(schema=None):
    with _pool_lock:
        for key in [k for k in _pools if schema is None or k[1] == schema]:
            _pools.pop(key).close()


@contextmanager
def system():
    """Run background work (anchoring, notification delivery) as the worker role's system actor."""
    token = _system.set(True)
    try:
        yield
    finally:
        _system.reset(token)


@contextmanager
def acting_as(uid):
    """Default actor for connections opened inside the block (workers, tests, scripts)."""
    token = _actor_default.set(uid)
    try:
        yield
    finally:
        _actor_default.reset(token)


@contextmanager
def connect(path, write=False, admin=False):
    schema = schema_for(path)
    use_system = _system.get() and bool(worker_url()) and not admin
    url = admin_url() if admin else (worker_url() if use_system else app_url())
    pool = _pool(url, schema)
    with pool.connection() as raw:
        raw.isolation_level = None if write else psycopg.IsolationLevel.REPEATABLE_READ
        conn = Conn(raw, write, schema, actor=_actor_default.get(), system=use_system)
        yield conn  # pool commits on success and rolls back on exception


# ------------------------------------------------------------------ migrations


_seen = set()


def _owner_schema_setup(raw, schema):
    raw.execute(f'CREATE SCHEMA IF NOT EXISTS "{schema}"')
    raw.execute("CREATE EXTENSION IF NOT EXISTS citext WITH SCHEMA public")


def reset_schema(path):
    """Test helper: drop and recreate the schema belonging to this DB_PATH."""
    schema = schema_for(path)
    close_pools(schema)
    forget_catalog(schema)
    with psycopg.connect(admin_url(), autocommit=True) as raw:
        raw.execute(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE')
    return schema


def applied(path):
    with connect(path, admin=True) as c:
        return [r["version"] for r in c.execute("SELECT version FROM schema_migrations ORDER BY version").fetchall()]


def migrate(path, env, mode, load_catalog):
    """Apply migrations/pg/*.sql once each (recorded with a sha256), then the profile catalog."""
    schema = schema_for(path)
    if os.environ.get("JL_PG_SCHEMA_FROM_PATH") == "1" and path not in _seen:
        reset_schema(path)  # per-test isolation: a new DB_PATH starts from an empty schema
    _seen.add(path)
    with psycopg.connect(admin_url(), autocommit=True) as raw:
        raw.execute("SELECT pg_advisory_lock(hashtext('jetalink:migrate'))")
        try:
            _owner_schema_setup(raw, schema)
        finally:
            raw.execute("SELECT pg_advisory_unlock(hashtext('jetalink:migrate'))")
    forget_catalog(schema)
    with connect(path, write=True, admin=True) as c:
        c.raw.execute("SELECT pg_advisory_xact_lock(hashtext('jetalink:migrate'))")
        c.raw.execute(
            """CREATE TABLE IF NOT EXISTS schema_migrations(
            version TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'utc','YYYY-MM-DD"T"HH24:MI:SS"Z"'))"""
        )
        done = {r["version"]: r["sha256"] for r in c.execute("SELECT version,sha256 FROM schema_migrations").fetchall()}
        for name in ORDER:
            body = (MIGRATIONS / name).read_text(encoding="utf-8-sig")
            digest = hashlib.sha256(body.encode()).hexdigest()
            if name in done:
                if done[name] != digest:
                    raise RuntimeError(f"Applied migration {name} was edited")
                continue
            c.raw.execute(body.replace("@SCHEMA@", f'"{schema}"'))
            c.execute("INSERT INTO schema_migrations(version,sha256) VALUES(?,?)", (name, digest))
        forget_catalog(schema)
        load_catalog(c)
        tag = f"{env}-{mode}"
        if not c.execute("SELECT * FROM config").fetchone():
            c.execute("INSERT INTO config VALUES(?)", (tag,))
        if not c.execute("SELECT * FROM config WHERE mode=?", (tag,)).fetchone():
            raise RuntimeError("Database environment mismatch")
    grant_roles(path)


def grant_roles(path):
    """Grant the application and worker roles access, if those roles exist. See docs/PostgreSQL.md."""
    schema = schema_for(path)
    with psycopg.connect(admin_url(), autocommit=True) as raw:
        for role, kind in (("jetalink_app", "app"), ("jetalink_worker", "worker")):
            if not raw.execute("SELECT 1 FROM pg_roles WHERE rolname=%s", (role,)).fetchone():
                continue
            raw.execute(f'GRANT USAGE ON SCHEMA "{schema}" TO {role}')
            raw.execute(f'GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA "{schema}" TO {role}')
            raw.execute(f'GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA "{schema}" TO {role}')
            # the audit chains and the migration ledger are append-only for the application
            for table in ("authorization_decisions", "credential_events", "audit_checkpoints"):
                raw.execute(f'REVOKE UPDATE,DELETE ON "{schema}".{table} FROM {role}')
            raw.execute(f'REVOKE ALL ON "{schema}".schema_migrations FROM {role}')
            raw.execute(f'REVOKE ALL ON "{schema}".jl_private FROM {role}')
            for fn in POLICY_FUNCTIONS:
                raw.execute(f'GRANT EXECUTE ON FUNCTION "{schema}".{fn} TO {role}')
            raw.execute(f'REVOKE UPDATE,DELETE ON "{schema}".verification_events FROM {role}')
            if kind == "worker":
                raw.execute(f'GRANT EXECUTE ON FUNCTION "{schema}".set_system() TO {role}')


def provision_roles(admin_dsn, app_password, worker_password=None):
    """Create the non-owner login roles (run once per cluster by the operator, not by the app)."""
    with psycopg.connect(admin_dsn, autocommit=True) as raw:
        for role, pw in (("jetalink_app", app_password), ("jetalink_worker", worker_password)):
            if pw is None:
                continue
            exists = raw.execute("SELECT 1 FROM pg_roles WHERE rolname=%s", (role,)).fetchone()
            verb = "ALTER" if exists else "CREATE"
            raw.execute(
                pgsql.SQL(verb + " ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD {}").format(
                    pgsql.Identifier(role), pgsql.Literal(pw)
                )
            )


def with_user(url, user, password):
    """The same server and database under another login role (never logged)."""
    parts = conninfo_to_dict(url)
    parts["user"], parts["password"] = user, password
    return make_conninfo(**parts)


def redact(url):
    p = urlparse(url)
    return f"{p.scheme}://{p.hostname}:{p.port}{p.path}"
