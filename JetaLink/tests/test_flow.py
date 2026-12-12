import json
import os
import pytest
from fastapi.testclient import TestClient
import app
import registry_client as reg


@pytest.fixture()
def api(tmp_path,monkeypatch):
    monkeypatch.setattr(app,"db_path",str(tmp_path/"test.sqlite"))
    monkeypatch.setattr(app,"code","")
    monkeypatch.setattr(app,"mode","demo")
    with app.transaction() as db:
        db.executescript(app.Path("migrations/001.sql").read_text())
        db.execute("INSERT INTO runs(mode,created) VALUES('demo',?)",(app.now(),))
    with TestClient(app.app) as client:
        yield client


def state(api):
    return api.get("/api/state").json()


def act(api,action,status=200,actor=None,**params):
    s=state(api)
    token=api.post("/api/rehearsal",json={"role":actor or s["roles"][action]}).json()["ticket"]
    data=dict(run=s["run"],revision=len(s["events"]),action=action)|params
    res=api.post("/api/action",json=data,headers={"Authorization":"Bearer "+token})
    assert res.status_code==status,res.text
    return res.json()


def verify(api,e,modified=False):
    record=e["record"].copy()
    if modified:
        record["subject"]="KS-014"
    res=api.post("/api/verify",json=dict(event=e["id"],record=record))
    assert res.status_code==200,res.text
    value=res.json()
    assert value["ok"] is not modified
    assert bool(value["contract"])==(app.mode=="live")
    return value


def scenario(api):
    act(api,"issue",403,actor="social")
    life=act(api,"issue")["life"]
    act(api,"issue",409)
    act(api,"attest",422)
    act(api,"attest",translation=True)
    s=act(api,"notify")
    assert s["notice"]["record"]["mismatch"] and s["status"]=="valid"
    act(api,"confirm",409,reviewed=True)
    act(api,"review",409)
    act(api,"correct",422)
    s=act(api,"correct",reviewed=True)
    assert s["decision"]["tar"]==s["notice"]["tar"]
    assert s["decision"]["version"]==2
    act(api,"maintain")
    act(api,"maintain",409)
    act(api,"dismiss")
    assert act(api,"amend")["todo"]==[]
    evidence=[verify(api,e) for e in state(api)["events"]]
    assert evidence[2]["latest"]==2
    evidence.append(verify(api,s["decision"],True))
    assert len(state(TestClient(app.app))["events"])==7
    assert not act(api,"reset")["events"]
    verify(api,life)
    return evidence


def test_demo(api):
    scenario(api)


@pytest.mark.skipif(os.getenv("TEST_LIVE")!="1",reason="requires local Docker stack")
def test_live(api,monkeypatch):
    monkeypatch.setattr(app,"mode","live")
    with app.transaction() as db:
        db.execute("INSERT INTO runs(mode,created) VALUES('live',?)",(app.now(),))
    evidence=scenario(api)
    app.Path("docs/registry-run.json").write_text(json.dumps(evidence,indent=2))


def test_expiry_and_revocation(api,monkeypatch):
    monkeypatch.setattr(app,"now",lambda:"2026-08-31T11:00:00+00:00")
    s=act(api,"issue")
    assert s["life"]["record"]["until"].startswith("2027-02-28")
    monkeypatch.setattr(app,"now",lambda:"2027-03-01T11:00:00+00:00")
    assert state(api)["status"]=="expired"
    s=act(api,"renew")
    assert s["status"]=="valid"
    assert act(api,"revoke")["status"]=="revoked"
    assert verify(api,s["life"])["latest"]==3
    act(api,"revoke",409)


def test_confirmation(api):
    act(api,"issue")
    act(api,"notify",reference="KS-041")
    act(api,"confirm",reviewed=True)
    act(api,"maintain",409)
    act(api,"support")
    act(api,"review")
    assert not act(api,"accept")["todo"]


def test_unavailable(api,monkeypatch):
    monkeypatch.setattr(reg,"RPC","http://127.0.0.1:1")
    monkeypatch.setattr(app,"mode","live")
    with app.transaction() as db:
        db.execute("INSERT INTO runs(mode,created) VALUES('live',?)",(app.now(),))
    act(api,"issue",503)
    assert not state(api)["events"]


def test_guard(api,monkeypatch):
    assert api.post("/api/action",json={}).status_code==422
    assert api.post("/api/action",json=dict(action="issue",run=1,revision=0)).status_code==403
    act(api,"issue",409,revision=1)
    act(api,"issue",422,reference="unknown")
    monkeypatch.setattr(app,"code","demo-test")
    assert api.get("/api/state").status_code==401


def test_canonical():
    assert reg.digest({"b":2,"a":1})==reg.digest({"a":1,"b":2})
    assert set(reg.payload({"name":"private"}))=={"format","commitment"}

