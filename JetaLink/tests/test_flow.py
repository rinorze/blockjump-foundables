import os
import secrets
import uuid
import pytest
from fastapi.testclient import TestClient
from core import db, service
from core.models import Member, Person
import app
import registry_client as reg


@pytest.fixture()
def env(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "PATH", str(tmp_path / "pilot.sqlite"))
    monkeypatch.setattr(db, "ENV", "test")
    monkeypatch.setattr(db, "MODE", "demo")
    db.migrate()
    return bootstrap()


def bootstrap():
    users = {}
    with db.connect(True) as c:
        pid = service.person(c, Person(name="Fictional Person", town="Prizren"))
        for role in [
            "admin",
            "social",
            "pension",
            "health",
            "civil",
            "citizen",
            "verifier",
            "consular",
        ]:
            oid = c.execute(
                "INSERT INTO orgs(name,role) VALUES(?,?)", (role, role)
            ).lastrowid
            pw = secrets.token_urlsafe()
            service.member(
                c,
                Member(
                    org=oid,
                    handle=role,
                    password=pw,
                    person=pid if role == "citizen" else None,
                ),
            )
            users[role] = (oid, pw)
    return users


def client(env, role):
    c = TestClient(app.app, headers={"X-JetaLink": "1"})
    assert (
        c.post(
            "/api/login", json={"handle": role, "password": env[role][1]}
        ).status_code
        == 200
    )
    return c


def post(c, path, data, status=200, key=None):
    r = c.post(
        "/api/" + path, headers={"Idempotency-Key": key or str(uuid.uuid4())}, json=data
    )
    assert r.status_code == status, (path, r.text)
    return r.json()


def work(c):
    return c.get("/api/work").json()


def create(env, c, person=1):
    return post(
        c,
        "cases",
        dict(
            person=person,
            title="Test case",
            owner=env["civil"][0],
            priority="urgent",
            assigned=[env[r][0] for r in ["health", "social", "pension"]],
        ),
    )["id"]


def change(c, cid, a, status=200, **p):
    rev = next(x["revision"] for x in work(c)["cases"] if x["id"] == cid)
    return post(
        c,
        f"cases/{cid}",
        dict(action=a, body="Fictional supporting details", revision=rev) | p,
        status,
    )


def verify(c, e, bad=False):
    result = post(
        c,
        "verify",
        dict(entry=e["id"], record=e["record"] | ({"body": "changed"} if bad else {})),
    )
    assert result["ok"] is not bad
    assert bool(result["contract"]) == (db.MODE == "live")
    return result


def scenario(env):
    civil, social, pension, health, cit, verifier = [
        client(env, r)
        for r in ("civil", "social", "pension", "health", "citizen", "verifier")
    ]
    pid = post(civil, "people", dict(name="Synthetic Subject", town="Pejë"))["id"]
    cid = create(env, civil, pid)
    assert not work(cit)["cases"]
    assert not work(verifier)["cases"]
    change(civil, cid, "share", org=env["verifier"][0])
    change(pension, cid, "issue", kind="life", expires="2031-05-09")
    old = work(verifier)["entries"][0]
    verify(verifier, old)
    change(
        verifier,
        cid,
        "correct",
        403,
        target=old["id"],
        confirm=True,
        expires="2032-05-09",
    )
    change(civil, cid, "issue", kind="residence")
    other = work(social)["entries"][0]
    for c, e in [(social, old), (pension, old), (social, other)]:
        change(c, cid, "decide", 409, target=e["id"], outcome="retain")
        verify(c, e)
        change(c, cid, "decide", target=e["id"], outcome="retain")
    change(health, cid, "issue", kind="notice", ref="INCORRECT", related=old["id"])
    issue = work(civil)["issues"][0]
    assert issue["kind"] == "mismatch"
    change(civil, cid, "dismiss", issue=issue["id"], confirm=True)
    change(
        pension, cid, "correct", target=old["id"], expires="2032-05-09", confirm=True
    )
    new = work(pension)["entries"][0]
    assert old["tar"] == new["tar"] and new["version"] == 2
    tasks = work(civil)["reviews"]
    assert len(tasks) == 2 and all(x["source"] == old["id"] for x in tasks)
    change(civil, cid, "resolve", 409)
    change(social, cid, "decide", 409, target=old["id"], outcome="retain")
    for c in [pension, social]:
        task = next(x["id"] for x in tasks if x["org"] == work(c)["user"]["org"])
        change(health, cid, "ack", 403, review=task)
        change(c, cid, "ack", 409, review=task)
        verify(c, new)
        change(c, cid, "decide", 409, target=new["id"], outcome="retain")
        row = next(x for x in work(c)["reviews"] if x["id"] == task)
        assert row["delivered"] == 0
        post(c, "seen", {})
        assert (
            next(x for x in work(civil)["reviews"] if x["id"] == task)["delivered"] == 1
        )
        change(c, cid, "reassess", 409, review=task, outcome="refer")
        change(c, cid, "ack", review=task)
        change(c, cid, "ack", 409, review=task)
        change(c, cid, "reassess", review=task, outcome="refer")
    change(civil, cid, "resolve")
    change(civil, cid, "archive")
    assert verify(verifier, old)["latest"] == 2
    verify(verifier, new, True)
    if db.MODE == "live":
        proof = dict(tar=old["tar"], version=1, commitment=reg.digest(old["record"]))
        anon = TestClient(app.app, headers={"X-JetaLink": "1"})
        assert post(anon, "public", proof)["ok"]
        assert not post(anon, "public", proof | {"commitment": "0x" + "0" * 64})["ok"]
    db.migrate()
    assert work(client(env, "civil"))["cases"][0]["state"] == "archived"


def test_workflow(env):
    scenario(env)


@pytest.mark.skipif(os.getenv("TEST_LIVE") != "1", reason="requires local Compellio")
def test_dcap(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "PATH", str(tmp_path / "live.sqlite"))
    monkeypatch.setattr(db, "ENV", "test")
    monkeypatch.setattr(db, "MODE", "live")
    db.migrate()
    scenario(bootstrap())


def test_guards(env):
    c = client(env, "civil")
    cid = create(env, c)
    key = str(uuid.uuid4())
    post(c, "people", {"name": "Demo Test", "town": "Test"}, key=key)
    post(c, "people", {"name": "Demo Test", "town": "Test"}, 409, key)
    change(c, cid, "note")
    change(c, cid, "priority", 409, revision=0, priority="urgent")
    cit = client(env, "citizen")
    assert not any(x["internal"] for x in work(cit)["activity"])
    change(cit, cid, "appeal")
    change(cit, cid, "issue", 403, kind="life")
    assert c.post("/api/logout", json={}).status_code == 200
    assert c.get("/api/work").status_code == 401
    assert TestClient(app.app).get("/api/work").status_code == 401
    assert TestClient(app.app).post("/api/login", json={}).status_code == 415


def test_expiry_renew_revoke(env):
    c = client(env, "civil")
    cid = create(env, c)
    change(c, cid, "issue", 422, kind="residence", expires="2000-01-01")
    change(c, cid, "issue", kind="residence", expires="2030-05-02")
    old = work(c)["entries"][0]
    change(c, cid, "renew", target=old["id"], confirm=True, expires="2031-01-01")
    change(c, cid, "revoke", target=work(c)["entries"][0]["id"], confirm=True)
    assert not service.valid(work(c)["entries"][0])
    assert verify(c, old)["latest"] == 3


def test_down(env, monkeypatch):
    c = client(env, "civil")
    cid = create(env, c)
    monkeypatch.setattr(db, "MODE", "live")
    monkeypatch.setattr(reg, "RPC", "http://127.0.0.1:1")
    change(c, cid, "issue", 503, kind="residence")
    assert not work(c)["entries"]


def test_resident_requests(env):
    civil, resident = [client(env, r) for r in ("civil", "citizen")]
    cid = create(env, civil)
    assert len(work(resident)["orgs"]) == 4
    change(civil, cid, "issue", kind="residence")
    source = work(resident)["entries"][0]["id"]
    change(resident, cid, "request", target=source)
    request = work(civil)["issues"][0]["id"]
    change(resident, cid, "appeal", target=source)
    change(resident, cid, "evidence", body="A corrected fictional document")
    change(resident, cid, "note", 403)
    change(civil, cid, "correct", target=source, confirm=True, issue=request)
    appeal, resolved = work(resident)["issues"]
    assert not appeal["resolved"] and resolved["resolved"]
    change(civil, cid, "resolve", 409)
    change(civil, cid, "dismiss", issue=appeal["id"], confirm=True)
    change(civil, cid, "resolve")
    change(civil, cid, "archive")
    change(resident, cid, "appeal")
    assert work(civil)["cases"][0]["state"] == "disputed"


def test_source_scope(env):
    civil, resident = [client(env, r) for r in ("civil", "citizen")]
    cid = create(env, civil)
    other = create(env, civil)
    change(resident, cid, "evidence", sha256="a" * 64)
    evidence = work(civil)["activity"][0]
    change(civil, other, "issue", 404, kind="civil", evidence=evidence["id"])
    change(civil, cid, "issue", kind="civil", evidence=evidence["id"])
    row = work(resident)["entries"][0]
    assert row["record"]["evidence"]["sha256"] == "a" * 64
    assert "sha256" not in str(reg.payload(row["record"]))
    row["record"]["evidence"]["body"] = "edited"
    assert not post(resident, "verify", dict(entry=row["id"], record=row["record"]))[
        "ok"
    ]


def test_error_privacy(env):
    c = TestClient(app.app, headers={"X-JetaLink": "1"})
    pw = secrets.token_urlsafe(180)
    r = c.post("/api/login", json={"handle": "civil", "password": pw})
    assert r.status_code == 422 and pw not in r.text


def test_membership(env):
    c = client(env, "admin")
    worker = client(env, "health")
    post(c, "access", {"user": work(worker)["user"]["id"], "enabled": False})
    assert worker.get("/api/work").status_code == 401
    post(c, "access", {"user": work(c)["user"]["id"], "enabled": False}, 403)
