"""PostgreSQL backend: migrations, translation layer, seeds, and row-level-security isolation.

Needs a throw-away server, for example (host port 55432):

    docker run -d --name jl-pg-test -p 127.0.0.1:55432:5432 -e POSTGRES_PASSWORD=<test password> \\
        -e POSTGRES_DB=jl_test postgres:17-bookworm
    TEST_DATABASE_URL=postgresql://postgres:<test password>@127.0.0.1:55432/jl_test pytest tests/test_postgres.py

The URL must belong to a superuser or database owner: the tests create the jetalink_app and
jetalink_worker roles and one schema per test world (jlt_<hash>). Without TEST_DATABASE_URL every
test here is skipped. All data is fictional; the role passwords below only exist in the test cluster.
"""

import os
import sqlite3
import threading
import time
import uuid
from contextlib import contextmanager

import pytest

URL = os.environ.get("TEST_DATABASE_URL")
if not URL:
    pytest.skip("TEST_DATABASE_URL not set: PostgreSQL tests skipped", allow_module_level=True)
psycopg = pytest.importorskip("psycopg")

from fastapi import HTTPException  # noqa: E402
from core import auth, credentials as cr, db, service as svc  # noqa: E402
from core import pg  # noqa: E402
from core.db import many, one  # noqa: E402

APP_PW, WORKER_PW = "app-role-test-only", "worker-role-test-only"
RLS_TABLES = ["credentials", "credential_versions", "credential_drafts", "shares", "share_recipients",
              "reliances", "reliance_reviews", "correction_requests", "templates", "anchor_jobs",
              "verification_events"]


@pytest.fixture(scope="module", autouse=True)
def cluster():
    """Roles live at cluster level. Created once per run, with test-only passwords."""
    mp = pytest.MonkeyPatch()
    mp.setenv("JL_PG_SCHEMA_FROM_PATH", "1")
    mp.setenv("DATABASE_URL", URL)
    mp.setenv("DATABASE_ADMIN_URL", URL)
    mp.setenv("DATABASE_WORKER_URL", pg.with_user(URL, "jetalink_worker", WORKER_PW))
    mp.setattr(db, "USE_PG", True)
    mp.setattr(db, "ENV", "test")
    mp.setattr(db, "MODE", "demo")
    pg.provision_roles(URL, APP_PW, WORKER_PW)
    yield
    pg.close_pools()
    mp.undo()


def configure(monkeypatch, path, role="owner"):
    monkeypatch.setattr(db, "PATH", path)
    monkeypatch.setenv("DATABASE_URL", URL if role == "owner" else pg.with_user(URL, "jetalink_app", APP_PW))


@pytest.fixture()
def empty(monkeypatch):
    configure(monkeypatch, "pgtest-" + uuid.uuid4().hex)
    db.migrate()
    return db.PATH


# ---------------------------------------------------------------- migrations


def test_migrations_from_empty_are_recorded_and_idempotent(empty):
    done = pg.applied(empty)
    assert done == pg.ORDER
    db.migrate()  # second run changes nothing
    assert pg.applied(empty) == pg.ORDER
    with pg.connect(empty, admin=True) as c:
        rows = many(c, "SELECT version,sha256 FROM schema_migrations")
        assert all(len(r["sha256"]) == 64 for r in rows)
        assert one(c, "SELECT count(*) AS n FROM credential_types")["n"] >= 1  # catalog loaded
        assert one(c, "SELECT mode FROM config")["mode"] == "test-demo"


def test_an_edited_applied_migration_is_refused(empty, monkeypatch, tmp_path):
    copy = tmp_path / "pg"
    copy.mkdir()
    for f in pg.MIGRATIONS.glob("*.sql"):
        (copy / f.name).write_text(f.read_text(encoding="utf-8"), encoding="utf-8")
    (copy / "004_documents.sql").write_text("-- edited\n" + (copy / "004_documents.sql").read_text(encoding="utf-8"), encoding="utf-8")
    monkeypatch.setattr(pg, "MIGRATIONS", copy)
    with pytest.raises(RuntimeError, match="edited"):
        db.migrate()


def test_schema_matches_sqlite(empty, monkeypatch, tmp_path):
    """Same tables and same column names as the SQLite migrations (002 to 007)."""
    with pg.connect(empty, admin=True) as c:
        pg_cols = {}
        for r in many(c, """SELECT table_name,column_name FROM information_schema.columns
                            WHERE table_schema=current_schema() ORDER BY 1,ordinal_position"""):
            pg_cols.setdefault(r["table_name"], []).append(r["column_name"])
    for internal in ("schema_migrations", "jl_private"):
        pg_cols.pop(internal)
    monkeypatch.setattr(db, "USE_PG", False)
    monkeypatch.setattr(db, "PATH", str(tmp_path / "parity.sqlite"))
    db.migrate()
    lite = sqlite3.connect(db.PATH)
    names = [r[0] for r in lite.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
    lite_cols = {n: [r[1] for r in lite.execute(f'PRAGMA table_info("{n}")')] for n in names}
    assert set(pg_cols) == set(lite_cols)
    assert pg_cols == lite_cols  # same names in the same order (positional INSERT INTO t VALUES keeps working)


def test_case_insensitive_uniqueness(empty):
    with db.connect(True) as c:
        c.execute("INSERT INTO orgs(name,role) VALUES('Ardiana Clinic','x')")
    with pytest.raises(sqlite3.IntegrityError) as err:  # the PostgreSQL error is a sqlite3.IntegrityError too
        with db.connect(True) as c:
            c.execute("INSERT INTO orgs(name,role) VALUES('ARDIANA CLINIC','x')")
    assert isinstance(err.value.__cause__, psycopg.errors.UniqueViolation)
    with db.connect(True) as c:
        oid = c.execute("INSERT INTO orgs(name,role) VALUES('Other','x')").lastrowid
        c.execute("INSERT INTO users(handle,password,org) VALUES('Ana','p',?)", (oid,))
        assert one(c, "SELECT handle FROM users WHERE handle=?", "aNa")["handle"] == "Ana"  # lookups ignore case
    with pytest.raises(sqlite3.IntegrityError) as err:
        with db.connect(True) as c:
            c.execute("INSERT INTO users(handle,password,org) VALUES('ANA','p',?)", (oid,))
    assert isinstance(err.value.__cause__, psycopg.errors.UniqueViolation)
    with pytest.raises(sqlite3.IntegrityError) as err:
        with db.connect(True) as c:
            now = db.now()
            for name in ("Uni One", "uni one"):
                c.execute("INSERT INTO institutions(code,name,kind,municipality,legal_id,contact,created,updated) VALUES(?,?,?,?,?,?,?,?)",
                          (name.replace(" ", "")[:8] + name[0], name, "k", "m", "l", "c", now, now))
    assert isinstance(err.value.__cause__, psycopg.errors.UniqueViolation)


# ---------------------------------------------------------------- translation layer


def test_translation_rules():
    t = pg.translate
    assert t("SELECT * FROM a WHERE x=? AND y='a?b%c'")[0] == "SELECT * FROM a WHERE x=%s AND y='a?b%%c'"
    assert t("SELECT a.user FROM alerts a WHERE user=? AND note='user'")[0] == "SELECT a.\"user\" FROM alerts a WHERE \"user\"=%s AND note='user'"
    assert t("INSERT OR IGNORE INTO examples VALUES(?)")[0].endswith("ON CONFLICT DO NOTHING")
    assert t("INSERT INTO orgs(name) VALUES(?)")[1:] == ("insert", "orgs")
    assert t("PRAGMA foreign_keys=ON")[1] == "noop" and t("BEGIN IMMEDIATE")[1] == "noop"
    assert t("INSERT OR REPLACE INTO owners VALUES(?,?)")[1:] == ("replace", "owners")


def test_wrapper_semantics(empty):
    with db.connect(True) as c:
        oid = c.execute("INSERT INTO orgs(name,role) VALUES(?,?)", ("Wrapper Org", "r")).lastrowid
        assert isinstance(oid, int) and oid > 0
        assert c.execute("INSERT OR IGNORE INTO orgs(name,role) VALUES(?,?)", ("wrapper org", "r")).rowcount == 0
        pid = c.execute("INSERT INTO people(name,ref,town) VALUES(?,?,?)", ("P", "JL-1", "T")).lastrowid
        uid = c.execute("INSERT INTO users(handle,password,org,person) VALUES(?,?,?,?)", ("wrap", "x", oid, pid)).lastrowid
        cid = c.execute("INSERT INTO cases(person,title,priority,owner,updated) VALUES(?,?,?,?,?)", (pid, "t", "n", oid, "s")).lastrowid
        c.execute("INSERT INTO owners VALUES(?,?)", (cid, uid))
        c.execute("INSERT OR REPLACE INTO owners VALUES(?,?)", (cid, uid))  # idempotent replace on the primary key
        assert one(c, "SELECT count(*) AS n FROM owners")["n"] == 1
        c.execute("INSERT INTO sessions VALUES(?,?,?)", ("h", uid, 1))  # column "user" is quoted by the layer
        assert one(c, "SELECT s.user AS u FROM sessions s WHERE s.user=?", uid)["u"] == uid
        got = c.execute("INSERT INTO alerts(cid,user,action,stamp) VALUES(?,?,?,?) RETURNING id", (cid, uid, "a", "s")).fetchall()
        assert got[0]["id"] > 0
        c.executemany("INSERT INTO validations(entry,actor,ok,stamp) SELECT NULL,?,?,?", [(uid, True, "s"), (uid, False, "s")])
        assert many(c, "SELECT ok FROM validations ORDER BY id") == [{"ok": 1}, {"ok": 0}]  # booleans stored as 0/1
        assert one(c, "SELECT ? IS NULL AS n", None)["n"] is True  # no type-inference trouble with NULL parameters
        c.execute("PRAGMA foreign_keys=ON")


def test_failed_transaction_rolls_back(empty):
    with pytest.raises(RuntimeError):
        with db.connect(True) as c:
            c.execute("INSERT INTO orgs(name,role) VALUES('Gone','r')")
            raise RuntimeError("abort")
    with db.connect() as c:
        assert one(c, "SELECT count(*) AS n FROM orgs")["n"] == 0


def test_writers_are_serialised(empty):
    """Eight read-modify-write transactions in parallel lose no update: the advisory lock queues them."""
    with db.connect(True) as c:
        c.execute("INSERT INTO auth_throttle(scope,key,stamp) VALUES('t','k',0)")

    def bump():
        with db.connect(True) as c:
            n = one(c, "SELECT stamp FROM auth_throttle WHERE scope='t'")["stamp"]
            time.sleep(0.05)
            c.execute("UPDATE auth_throttle SET stamp=? WHERE scope='t'", (n + 1,))

    threads = [threading.Thread(target=bump) for _ in range(8)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    with db.connect() as c:
        assert one(c, "SELECT stamp FROM auth_throttle WHERE scope='t'")["stamp"] == 8


def test_commit_and_rollback_inside_a_connection(empty):
    with db.connect(True) as c:
        c.execute("INSERT INTO orgs(name,role) VALUES('kept','r')")
        c.commit()
        c.execute("INSERT INTO orgs(name,role) VALUES('dropped','r')")
        c.rollback()
        c.execute("INSERT INTO orgs(name,role) VALUES('after','r')")  # a new transaction begins by itself
    with db.connect() as c:
        assert [r["name"] for r in many(c, "SELECT name FROM orgs ORDER BY name")] == ["after", "kept"]


# ---------------------------------------------------------------- seeds and chains


@pytest.fixture(scope="module")
def world(cluster):
    """One seeded schema shared by the isolation tests. Seeded as owner, read as the app role."""
    mp = pytest.MonkeyPatch()
    path = "pgtest-world-" + uuid.uuid4().hex
    mp.setattr(db, "PATH", path)
    import seed
    import national_seed

    seed.setup()
    national_seed.national()
    mp.setenv("DATABASE_URL", pg.with_user(URL, "jetalink_app", APP_PW))
    yield path
    mp.undo()


class W:
    """Ids from the seeded scenario, read through the owner connection."""

    def __init__(self, path):
        with pg.connect(path, admin=True) as c:
            self.user = {r["handle"]: r["id"] for r in many(c, "SELECT id,handle FROM users")}
            self.inst = {r["code"]: r["id"] for r in many(c, "SELECT id,code FROM institutions")}
            self.cred = {r["credential_type"]: r for r in many(c, "SELECT * FROM credentials ORDER BY id")}
            self.total = {t: one(c, f"SELECT count(*) AS n FROM {t}")["n"] for t in RLS_TABLES}
            self.members = {r["handle"]: one(c, auth.MEMBER + " WHERE u.id=?", r["id"]) for r in many(c, "SELECT id,handle FROM users")}


@pytest.fixture(scope="module")
def ids(world):
    return W(world)


@contextmanager
def app(world, handle=None, write=False, ids_=None):
    """A connection as the restricted application role, bound to a user (or to nobody)."""
    with db.connect(write) as c:
        if handle:
            db.set_actor(c, ids_.user[handle])
        yield c


def test_seed_and_national_scenario_on_postgres(world, ids):
    assert len(ids.inst) >= 10 and len(ids.cred) >= 5 and all(ids.total[t] >= 0 for t in RLS_TABLES)
    with pg.connect(world, admin=True) as c:
        audit = cr.audit_check(c)
    assert audit["credential_events"]["intact"] and audit["credential_events"]["rows"] > 10
    assert audit["authorization_decisions"]["intact"] and audit["authorization_decisions"]["rows"] > 5
    assert ids.total["credentials"] >= 5 and ids.total["reliance_reviews"] >= 1 and ids.total["shares"] >= 1


def test_audit_chain_detects_tampering_on_postgres(world):
    with pg.connect(world, write=True, admin=True) as c:
        first = one(c, "SELECT id,body FROM credential_events ORDER BY id LIMIT 1")
        c.execute("UPDATE credential_events SET body=? WHERE id=?", ("tampered", first["id"]))
        broken = cr.audit_check(c)["credential_events"]
        assert not broken["intact"] and broken["first_broken"] == first["id"]
        c.execute("UPDATE credential_events SET body=? WHERE id=?", (first["body"], first["id"]))
        assert cr.audit_check(c)["credential_events"]["intact"]


# ---------------------------------------------------------------- the app role itself


def test_app_role_is_restricted(world):
    with db.connect() as c:
        r = one(c, "SELECT rolname,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb FROM pg_roles WHERE rolname=current_user")
        assert r["rolname"] == "jetalink_app"
        assert not (r["rolsuper"] or r["rolbypassrls"] or r["rolcreaterole"] or r["rolcreatedb"])
        owner = one(c, "SELECT tableowner FROM pg_tables WHERE schemaname=current_schema() AND tablename='credentials'")["tableowner"]
        assert owner != "jetalink_app"
        assert all(one(c, "SELECT relrowsecurity AS on FROM pg_class WHERE oid=to_regclass(?)", t)["on"] for t in RLS_TABLES)


@pytest.mark.parametrize("sql", [
    "ALTER TABLE credentials DISABLE ROW LEVEL SECURITY",
    "DROP POLICY credentials_staff ON credentials",
    "CREATE POLICY open ON credentials FOR ALL USING (true)",
    "SELECT * FROM jl_private",
    "SELECT ctx_sig('uid','1')",
    "SELECT set_system()",
    "UPDATE credential_events SET body='x'",
    "DELETE FROM authorization_decisions",
    "UPDATE verification_events SET outcome='x'",
    "DELETE FROM schema_migrations",
    "CREATE TABLE x(a int)",
    "SET ROLE postgres",
    "ALTER ROLE jetalink_app BYPASSRLS",
])
def test_app_role_cannot_do_privileged_things(world, sql):
    with pytest.raises(psycopg.errors.Error) as err:
        with db.connect(True) as c:
            c.raw.execute(sql)
    assert isinstance(err.value, (psycopg.errors.InsufficientPrivilege, psycopg.errors.UndefinedObject)), err.value


def test_no_actor_sees_nothing(world, ids):
    with db.connect() as c:
        for t in RLS_TABLES:
            assert one(c, f"SELECT count(*) AS n FROM {t}")["n"] == 0, t
        # Tables outside the isolation list stay readable: login needs users, verification needs institutions.
        assert one(c, "SELECT count(*) AS n FROM institutions")["n"] > 5


def test_institution_staff_see_only_their_own_rows(world, ids):
    with app(world, "arb_registrar", ids_=ids) as c:
        rows = many(c, "SELECT * FROM credentials")
        assert {r["institution"] for r in rows} == {ids.inst["ARB-UNI"]} and len(rows) >= 1
        assert one(c, "SELECT count(*) AS n FROM credential_versions")["n"] >= 1
        assert many(c, "SELECT * FROM credentials WHERE institution=?", ids.inst["GJK-VET"]) == []
        assert many(c, "SELECT * FROM credential_versions WHERE credential=?", ids.cred["vocational_certificate"]["id"]) == []
    with app(world, "gjk_trainer", ids_=ids) as c:
        assert [r["credential_type"] for r in many(c, "SELECT * FROM credentials")] == ["vocational_certificate"]
        assert many(c, "SELECT * FROM anchor_jobs WHERE credential=?", ids.cred["higher_education_diploma"]["id"]) == []
        assert many(c, "SELECT * FROM templates WHERE institution=?", ids.inst["ARB-UNI"]) == []
        assert many(c, "SELECT * FROM correction_requests") == []


def test_cross_tenant_writes_are_refused(world, ids):
    diploma = ids.cred["higher_education_diploma"]["id"]
    with app(world, "gjk_trainer", write=True, ids_=ids) as c:
        assert c.execute("UPDATE credentials SET status='revoked' WHERE id=?", (diploma,)).rowcount == 0
        assert c.execute("DELETE FROM credential_versions WHERE credential=?", (diploma,)).rowcount == 0
    with pytest.raises(psycopg.errors.InsufficientPrivilege):  # new row would belong to another institution
        with app(world, "gjk_trainer", write=True, ids_=ids) as c:
            c.execute("INSERT INTO templates(institution,credential_type,type_version,name,fixed,author,created) VALUES(?,?,?,?,?,?,?)",
                      (ids.inst["ARB-UNI"], "higher_education_diploma", 1, "evil", "{}", ids.user["gjk_trainer"], db.now()))
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with app(world, "gjk_trainer", write=True, ids_=ids) as c:
            c.execute("UPDATE credentials SET institution=? WHERE institution=?", (ids.inst["ARB-UNI"], ids.inst["GJK-VET"]))
    with pg.connect(world, admin=True) as c:  # nothing changed
        assert one(c, "SELECT status FROM credentials WHERE id=?", diploma)["status"] == "active"


def test_context_cannot_be_forged_except_through_set_actor(world, ids):
    mine, theirs = ids.user["gjk_trainer"], ids.user["arb_registrar"]
    forged = [
        f"SELECT set_config('jetalink.uid', '{theirs}', true)",
        f"SET LOCAL jetalink.uid = '{theirs}'",
    ]
    for sql in forged:
        with app(world, "gjk_trainer", ids_=ids) as c:  # legitimately Gjakova
            assert one(c, "SELECT actor() AS a")["a"] == mine  # transaction started, context in place
            c.raw.execute(sql)  # the app is free to try
            assert one(c, "SELECT actor() AS a")["a"] is None  # a mismatching signature voids the context
            assert many(c, "SELECT DISTINCT institution FROM credentials") == [], sql  # and never escalates
    with db.connect() as c:  # no actor at all, then a forged uid
        c.raw.execute("SELECT set_config('jetalink.uid', %s, true), set_config('jetalink.sig', 'x', true)", (str(theirs),))
        assert one(c, "SELECT actor() AS a")["a"] is None
        assert one(c, "SELECT count(*) AS n FROM credentials")["n"] == 0
    with app(world, "gjk_trainer", ids_=ids) as c:  # copying the signature minted for another uid
        sig = one(c, "SELECT current_setting('jetalink.sig') AS s")["s"]
        c.raw.execute("SELECT set_config('jetalink.uid', %s, true), set_config('jetalink.sig', %s, true)", (str(theirs), sig))
        assert one(c, "SELECT actor() AS a")["a"] is None
    # the one sanctioned path
    with db.connect() as c:
        db.set_actor(c, theirs)
        assert one(c, "SELECT actor() AS a")["a"] == theirs
        assert one(c, "SELECT count(*) AS n FROM credentials")["n"] >= 1
    # the context is transaction-local: it does not leak into the next transaction on a pooled connection
    with db.connect() as c:
        assert one(c, "SELECT actor() AS a")["a"] is None and one(c, "SELECT count(*) AS n FROM credentials")["n"] == 0
    assert mine != theirs


def test_holder_sees_only_their_own_credentials(world, ids):
    with app(world, "citizen", ids_=ids) as c:
        rows = many(c, "SELECT c.id,c.holder FROM credentials c")
        assert rows and {r["holder"] for r in rows} == {ids.members["citizen"]["person"]}
        licence = ids.cred["health_professional_licence"]["id"]  # issued to another person
        assert licence not in {r["id"] for r in rows}
        wallet = cr.wallet(c, ids.members["citizen"])
        assert wallet and all(w["public_id"] for w in wallet)
        assert many(c, "SELECT * FROM credential_drafts") == []  # drafts are institution business


def test_platform_roles_read_everything_and_write_nothing(world, ids):
    with app(world, "auditor", ids_=ids) as c:
        assert one(c, "SELECT count(*) AS n FROM credentials")["n"] == ids.total["credentials"]
        assert one(c, "SELECT count(*) AS n FROM credential_versions")["n"] == ids.total["credential_versions"]
    with app(world, "auditor", write=True, ids_=ids) as c:
        assert c.execute("UPDATE credentials SET status='revoked'").rowcount == 0


def test_receiving_institution_sees_shared_credential_only(world, ids):
    diploma = ids.cred["higher_education_diploma"]["id"]
    with app(world, "kodra_hr", ids_=ids) as c:
        assert [r["id"] for r in many(c, "SELECT id FROM credentials")] == [diploma]
        assert one(c, "SELECT count(*) AS n FROM shares")["n"] >= 1
        assert one(c, "SELECT count(*) AS n FROM credential_versions")["n"] == 0  # personal data stays with issuer and holder
        assert one(c, "SELECT count(*) AS n FROM reliances")["n"] >= 1
        reviews = cr.reviews_for(c, ids.members["kodra_hr"])
        assert reviews and reviews[0]["public_id"]
    with app(world, "chamber_clerk", ids_=ids) as c:  # another institution cannot reach that share
        assert many(c, "SELECT * FROM shares") == []


def test_core_functions_are_isolated_by_the_database_itself(world, ids):
    """Even application code that forgets its own permission check cannot cross tenants."""
    diploma, vet = ids.cred["higher_education_diploma"]["id"], ids.cred["vocational_certificate"]["id"]
    with app(world, "arb_registrar", ids_=ids) as c:
        d = cr.detail(c, ids.members["arb_registrar"], diploma)
        assert d["versions"] and d["reliances"]
        with pytest.raises(HTTPException) as err:
            cr.credential(c, vet)  # no permission test involved: the row is simply not there
        assert err.value.status_code == 404
        with pytest.raises(HTTPException) as err:
            cr.detail(c, ids.members["arb_registrar"], vet)
        assert err.value.status_code == 404


def test_public_verification_door(world, ids):
    pub = ids.cred["higher_education_diploma"]["public_id"]
    other = ids.cred["vocational_certificate"]["public_id"]
    with db.connect(True) as c:  # anonymous: no actor
        with pytest.raises(HTTPException) as err:
            cr.verify(c, pub)
        assert err.value.status_code == 404  # closed by default
    with db.connect(True) as c:
        db.open_verification(c, pub)
        result = cr.verify(c, pub)
        assert result["credential"]["id"] == pub and result["checks"]["authorization"]["level"] == "public"
        assert many(c, "SELECT id FROM credentials") == [{"id": ids.cred["higher_education_diploma"]["id"]}]  # exactly one
        with pytest.raises(HTTPException):
            cr.verify(c, other)  # the door opened for one credential only
    with db.connect() as c:
        assert one(c, "SELECT count(*) AS n FROM credentials")["n"] == 0  # and it closed with the transaction
        assert one(c, "SELECT open_verification(?) AS cid", "no-such-credential")["cid"] is None
    with pg.connect(world, admin=True) as c:
        assert one(c, "SELECT count(*) AS n FROM verification_events WHERE credential=?", ids.cred["higher_education_diploma"]["id"])["n"] >= 1


def test_verification_with_a_share_works_for_the_receiving_institution(world, ids):
    """verify() with a holder share token: the bound institution's verifier gets the shared fields."""
    holder = ids.members["citizen"]
    diploma = ids.cred["higher_education_diploma"]
    with app(world, "citizen", write=True, ids_=ids) as c:
        employer = one(c, "SELECT id FROM institutions WHERE code='KODRA'")["id"]
        token = cr.share(c, holder, diploma["id"], dict(fields=["programme"], purpose="Test", recipient_institution=employer, days=3))["token"]
    with app(world, "kodra_hr", write=True, ids_=ids) as c:
        db.open_verification(c, diploma["public_id"])
        out = cr.verify(c, diploma["public_id"], share_token=token, viewer=ids.members["kodra_hr"])
        assert out["checks"]["authorization"]["level"] == "holder_share" and "programme" in out["disclosed"]
    with app(world, "chamber_clerk", write=True, ids_=ids) as c:
        db.open_verification(c, diploma["public_id"])
        with pytest.raises(HTTPException) as err:
            cr.verify(c, diploma["public_id"], share_token=token, viewer=ids.members["chamber_clerk"])
        assert err.value.status_code == 403  # bound to another institution


def test_worker_role_and_system_context(world, ids):
    with db.connect() as c:  # the app role has no system context and cannot create one
        assert one(c, "SELECT count(*) AS n FROM anchor_jobs")["n"] == 0
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with db.connect() as c:
            c.raw.execute("SELECT set_system()")
    with db.system():
        with db.connect(True) as c:
            assert one(c, "SELECT current_user AS u")["u"] == "jetalink_worker"
            assert one(c, "SELECT count(*) AS n FROM anchor_jobs")["n"] == ids.total["anchor_jobs"] > 0
            assert one(c, "SELECT count(*) AS n FROM credentials")["n"] == ids.total["credentials"]
    with db.connect() as c:  # leaving the block ends it
        assert one(c, "SELECT count(*) AS n FROM anchor_jobs")["n"] == 0


def test_a_worker_connection_cannot_be_used_without_system(world, ids):
    with pg.connect(world, admin=False) as c:
        pass
    wk = pg.with_user(URL, "jetalink_worker", WORKER_PW)
    with psycopg.connect(wk, options=f"-c search_path={pg.schema_for(world)},public") as raw:
        assert raw.execute("SELECT count(*) FROM anchor_jobs").fetchone()[0] == 0  # no context, no rows
