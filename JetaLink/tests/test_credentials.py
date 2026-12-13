"""National credential engine: authority, lifecycle, verification, privacy and isolation.

Most tests are negative on purpose: each refusal must be safe and predictable.
"""

import json
import uuid
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from core import auth, credentials as cr, db, service as svc
from core.db import one
import registry_client as reg

SECRET = "fictional-test-password"
DIPLOMA = dict(programme="BSc Fictional Studies", level="master", awarded="2024-07-01", ects=120)


@pytest.fixture()
def world(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "PATH", str(tmp_path / "national.sqlite"))
    monkeypatch.setattr(db, "ENV", "test")
    monkeypatch.setattr(db, "MODE", "demo")
    import seed
    import national_seed

    seed.setup()
    national_seed.national()
    with db.connect(True) as c:
        c.execute("UPDATE users SET password=?", (auth.password(SECRET),))
    return World()


class World:
    def user(self, c, handle):
        return one(c, auth.MEMBER + " WHERE u.handle=?", handle)

    def inst(self, c, code):
        return one(c, "SELECT * FROM institutions WHERE code=?", code)["id"]

    def cred(self, c, code):
        return one(c, "SELECT * FROM credentials WHERE credential_type=? ORDER BY id LIMIT 1", code)

    def holder(self, c):
        return one(c, "SELECT p.ref FROM people p JOIN users u ON u.person=p.id WHERE u.handle='citizen'")["ref"]


def refused(status, fn, *args):
    with pytest.raises(HTTPException) as err:
        fn(*args)
    assert err.value.status_code == status, err.value.detail
    return err.value.detail


def issue_args(w, c, handle, code, ctype, data):
    return (c, w.user(c, handle), dict(institution=w.inst(c, code), credential_type=ctype,
                                        holder_ref=w.holder(c), data=data), svc.registry)


# ---------------------------------------------------------------- authority


def test_university_cannot_issue_medical_licence(world):
    with db.connect(True) as c:
        detail = refused(403, cr.issue, *issue_args(world, c, "arb_registrar", "ARB-UNI", "health_professional_licence",
                                                     dict(profession="nurse", scope="x" * 5, register_no="RN-0001")))
        assert "cannot issue" in detail


def test_hospital_cannot_change_university_diploma(world):
    with db.connect(True) as c:
        d = world.cred(c, "higher_education_diploma")
        refused(403, cr.change, c, world.user(c, "health"), d["id"],
                dict(kind="revoke", revision=d["revision"], reason="Not my institution"), svc.registry)


def test_pending_and_suspended_institutions_cannot_issue(world):
    with db.connect(True) as c:
        pending = world.inst(c, "DARD-UNI")
        reg_user = world.user(c, "arb_registrar")
        c.execute("INSERT INTO user_roles VALUES(?,?,'issuer')", (reg_user["id"], pending))
        assert "pending_authorization" in refused(403, cr.issue, c, reg_user, dict(
            institution=pending, credential_type="higher_education_diploma", holder_ref=world.holder(c), data=DIPLOMA), svc.registry)
        # The education authority suspends the university's diploma authority.
        cr.decide(c, world.user(c, "edu_reviewer"), world.inst(c, "ARB-UNI"), dict(
            decision="suspend", credential_type="higher_education_diploma", evidence="Fictional audit finding A-12",
            reason="Accreditation under review"))
        refused(403, cr.issue, *issue_args(world, c, "arb_registrar", "ARB-UNI", "higher_education_diploma", DIPLOMA))


def test_platform_operator_cannot_grant_authority(world):
    with db.connect(True) as c:
        admin = world.user(c, "admin")
        uni = world.inst(c, "DARD-UNI")
        assert "designated authority" in refused(403, cr.decide, c, admin, uni, dict(
            decision="grant", evidence="Operator says so", reason="Trying to activate"))
        refused(403, cr.decide, c, admin, world.inst(c, "ARB-UNI"), dict(
            decision="grant", credential_type="vocational_certificate", evidence="Operator says so", reason="Trying to grant"))
        # A security hold is allowed; lifting it is not.
        cr.decide(c, admin, world.inst(c, "ARB-UNI"), dict(decision="suspend", evidence="Incident INC-77 key exposure", reason="Security hold"))
        refused(403, cr.decide, c, admin, world.inst(c, "ARB-UNI"), dict(decision="reinstate", evidence="Incident closed", reason="Lift hold"))
        refused(403, cr.issue, *issue_args(world, c, "arb_registrar", "ARB-UNI", "higher_education_diploma", DIPLOMA))


def test_wrong_authority_and_unregistered_authorities(world):
    with db.connect(True) as c:
        # A health reviewer cannot authorize diplomas.
        refused(403, cr.decide, c, world.user(c, "health_reviewer"), world.inst(c, "ARB-UNI"), dict(
            decision="grant", credential_type="higher_education_diploma", evidence="Wrong authority", reason="Not my field"))
        # Nobody can register a new "authority" through the platform.
        refused(403, cr.register_institution, c, world.user(c, "admin"), dict(
            code="FAKE-AUTH", name="Self-declared authority", kind="education_authority", municipality="X",
            legal_id="X", contact="x", parent=None))


def test_four_eyes_approval(world):
    with db.connect(True) as c:
        cid = cr.issue(*issue_args(world, c, "arb_registrar", "ARB-UNI", "higher_education_diploma", DIPLOMA))
        row = cr.credential(c, cid)
        assert row["status"] == "pending_approval" and row["current"] == 0
        # An issuer cannot approve, and an approver cannot approve their own draft.
        refused(403, cr.approve, c, world.user(c, "arb_registrar"), cid, row["revision"], True, "", svc.registry)
        cr.approve(c, world.user(c, "arb_dean"), cid, row["revision"], True, "", svc.registry)
        assert cr.credential(c, cid)["status"] == "active"
        refused(409, cr.approve, c, world.user(c, "arb_dean"), cid, cr.credential(c, cid)["revision"], True, "", svc.registry)


def test_schema_validation(world):
    with db.connect(True) as c:
        for bad, word in [
            ({**DIPLOMA, "religion": "x"}, "unknown"),
            ({k: v for k, v in DIPLOMA.items() if k != "ects"}, "required"),
            ({**DIPLOMA, "level": "honorary"}, "option"),
            ({**DIPLOMA, "ects": 9999}, "range"),
            ({**DIPLOMA, "awarded": "2999-01-01"}, "future"),
        ]:
            assert word in refused(422, cr.issue, *issue_args(world, c, "arb_registrar", "ARB-UNI", "higher_education_diploma", bad))


def test_published_profile_is_immutable(world):
    with db.connect(True) as c:
        c.execute("UPDATE credential_types SET digest='tampered' WHERE code='civil_status_extract'")
        with pytest.raises(RuntimeError):
            cr.load_catalog(c)


# ---------------------------------------------------------------- verification


def test_layers_public_share_and_privacy(world):
    with db.connect(True) as c:
        d = world.cred(c, "higher_education_diploma")
        public = cr.verify(c, d["public_id"])
        assert public["checks"]["integrity"]["state"] == "simulated"
        assert public["checks"]["issuer_authority"]["state"] == "pass"
        assert public["checks"]["validity"] == {"state": "active", "amended": True}
        assert public["checks"]["recognition"]["state"] == "not_assessed"
        assert public["checks"]["authorization"]["level"] == "public"
        assert set(public["disclosed"]) == {"level"}  # public fields only
        assert "Lule" not in json.dumps(public) and "JL-" not in json.dumps(public["disclosed"])
        old = cr.verify(c, d["public_id"], version=1)
        assert old["checks"]["validity"]["state"] == "superseded"
        token = cr.share(c, world.user(c, "citizen"), d["id"], dict(fields=["holder_name", "grade"], purpose="Test", recipient_institution=world.inst(c, "KODRA")))["token"]
        shared = cr.verify(c, d["public_id"], share_token=token, viewer=world.user(c, "kodra_hr"))
        assert shared["checks"]["authorization"]["level"] == "holder_share"
        assert shared["disclosed"]["grade"] == "8.6" and "programme" not in shared["disclosed"]
        share_id = one(c, "SELECT id FROM shares ORDER BY id DESC LIMIT 1")["id"]
        cr.unshare(c, world.user(c, "citizen"), d["id"], share_id)
        refused(403, cr.verify, c, d["public_id"], token, world.user(c, "kodra_hr"))
        refused(403, cr.verify, c, d["public_id"], "a-token-that-was-never-issued-xx", world.user(c, "kodra_hr"))


def test_revoked_expired_and_tampered(world):
    with db.connect(True) as c:
        lic = world.cred(c, "health_professional_licence")
        assert cr.verify(c, lic["public_id"])["checks"]["validity"]["state"] == "revoked"
        fit = world.cred(c, "medical_fitness_certificate")
        assert cr.verify(c, fit["public_id"])["checks"]["validity"]["state"] == "expired"
        ext = world.cred(c, "civil_status_extract")
        row = one(c, "SELECT * FROM credential_versions WHERE credential=?", ext["id"])
        record = cr._record(row)
        record["data"]["municipality"] = "Elsewhere"
        c.execute("UPDATE credential_versions SET record=? WHERE id=?",
                  (cr.crypto.seal(json.dumps(record), "credential_versions.record"), row["id"]))
        assert cr.verify(c, ext["public_id"])["checks"]["integrity"]["state"] == "failed"


def test_audit_chain_detects_edits(world):
    with db.connect(True) as c:
        assert all(x["intact"] for x in cr.audit_check(c).values())
        c.execute("UPDATE authorization_decisions SET evidence='rewritten' WHERE id=5")
        result = cr.audit_check(c)["authorization_decisions"]
        assert result == {**result, "intact": False, "first_broken": 5}


# ---------------------------------------------------------------- isolation


def test_cross_institution_and_hierarchy_isolation(world):
    with db.connect(True) as c:
        d = world.cred(c, "higher_education_diploma")
        refused(403, cr.detail, c, world.user(c, "kodra_hr"), d["id"])
        refused(403, cr.detail, c, world.user(c, "health"), d["id"])
        assert cr.detail(c, world.user(c, "arb_admin"), d["id"])["public_id"] == d["public_id"]
        faculty, uni = world.inst(c, "ARB-UNI-ENG"), world.inst(c, "ARB-UNI")
        assert cr.can_read(c, world.user(c, "arb_admin"), faculty)  # parent administrator
        dean = world.user(c, "arb_dean")
        c.execute("INSERT INTO user_roles VALUES(?,?,'auditor')", (dean["id"], faculty))
        c.execute("DELETE FROM user_roles WHERE uid=? AND institution=?", (dean["id"], uni))
        assert not cr.can_read(c, dean, uni)  # a unit cannot read its parent


def test_holder_isolation(world):
    with db.connect(True) as c:
        d = world.cred(c, "higher_education_diploma")
        refused(403, cr.share, c, world.user(c, "arb_registrar"), d["id"], dict(fields=["level"], purpose="x", recipient_institution=world.inst(c, "KODRA")))
        lic = world.cred(c, "health_professional_licence")  # belongs to another person
        refused(403, cr.share, c, world.user(c, "citizen"), lic["id"], dict(fields=["profession"], purpose="x", recipient_institution=world.inst(c, "KODRA")))


# ---------------------------------------------------------------- reconciliation


def test_reliance_review_lifecycle(world):
    with db.connect(True) as c:
        hr, social = world.user(c, "kodra_hr"), world.user(c, "social")
        [review] = cr.reviews_for(c, hr)
        assert review["change"] == "amend" and review["version"] == 1 and review["outcome"] is None
        assert cr.reviews_for(c, social) == []
        refused(403, cr.review_act, c, social, review["id"], dict(action="acknowledge"))
        refused(409, cr.review_act, c, hr, review["id"], dict(action="resolve", outcome="maintained", reason="Checked the new grade"))
        cr.review_act(c, hr, review["id"], dict(action="acknowledge"))
        cr.review_act(c, hr, review["id"], dict(action="resolve", outcome="maintained", reason="Checked the new grade"))
        assert cr.reviews_for(c, hr)[0]["outcome"] == "maintained"
        # The diploma itself was not touched by the employer's decision.
        assert world.cred(c, "higher_education_diploma")["status"] == "active"


# ---------------------------------------------------------------- Registry failure


def test_registry_unavailable_during_issue_confirms_nothing(world, monkeypatch):
    from core import anchoring

    monkeypatch.setattr(db, "MODE", "live")
    monkeypatch.setattr(reg, "RPC", "http://127.0.0.1:9")
    monkeypatch.setattr(reg, "TAR", "http://127.0.0.1:9/api/v1/TAR")
    with db.connect(True) as c:
        cid = cr.issue(*issue_args(world, c, "civil", "PRZ-CIV", "civil_status_extract",
                                   dict(event="marriage", event_date="2020-05-05", municipality="Prizren")))
        job = one(c, "SELECT * FROM anchor_jobs WHERE credential=?", cid)
        assert job["state"] == "ready_for_anchor" and json.loads(job["body"])["commitment"] == job["commitment"]
        assert cr.credential(c, cid)["status"] == "draft" and cr.credential(c, cid)["current"] == 0
    claimed = anchoring._claim()
    assert anchoring.process(claimed) == "failed"
    with db.connect() as c:
        job = one(c, "SELECT * FROM anchor_jobs WHERE credential=?", cid)
        assert job["state"] == "failed" and job["tar"] is None
        cred = cr.credential(c, cid)
        assert cred["status"] == "draft" and cred["current"] == 0  # never reported as registered
        public = one(c, "SELECT public_id FROM credentials WHERE id=?", cid)["public_id"]
        refused(404, cr.verify, c, public)  # nothing to verify yet


# ---------------------------------------------------------------- HTTP


def login(client, handle):
    r = client.post("/api/login", json={"handle": handle, "password": SECRET}, headers={"x-jetalink": "1"})
    assert r.status_code == 200, r.text


def post(client, path, body):
    return client.post(path, json=body, headers={"x-jetalink": "1", "idempotency-key": str(uuid.uuid4())})


def test_http_api(world):
    import app

    client = TestClient(app.app)
    with db.connect() as c:
        d = world.cred(c, "higher_education_diploma")
    r = client.get(f"/api/v1/verify/{d['public_id']}")
    assert r.status_code == 200 and r.json()["checks"]["authorization"]["level"] == "public"
    assert client.get("/api/v1/verify/not-an-id").status_code == 422
    assert client.get("/api/v1/wallet").status_code == 401
    assert len(client.get("/api/v1/catalog").json()) == 5
    login(client, "citizen")
    wallet = client.get("/api/v1/wallet").json()
    mine = next(x for x in wallet if x["public_id"] == d["public_id"])
    with db.connect() as c:
        kodra = world.inst(c, "KODRA")
    share = post(client, f"/api/v1/wallet/{mine['id']}/shares", {"fields": ["programme"], "purpose": "Apply", "recipient_institution": kodra})
    assert share.status_code == 200
    token = share.json()["token"]
    # An anonymous visitor holding the token gets nothing: the share is bound to Kodra.
    anon = TestClient(app.app)
    assert post(anon, "/api/v1/verify", {"id": d["public_id"], "share": token}).status_code == 401
    kodra_client = TestClient(app.app)
    login(kodra_client, "kodra_hr")
    r = post(kodra_client, "/api/v1/verify", {"id": d["public_id"], "share": token})
    assert r.json()["disclosed"]["programme"] == "BSc Computer Engineering"
    assert client.get(f"/api/v1/credentials/{mine['id']}").status_code == 403
    client.cookies.clear()
    login(client, "arb_registrar")
    with db.connect() as c:
        uni = world.inst(c, "ARB-UNI")
    assert client.get(f"/api/v1/credentials?institution={uni}").status_code == 200
    assert client.get(f"/api/v1/credentials?institution={uni + 5}").status_code == 403
    r = post(client, "/api/v1/credentials", {"institution": uni, "credential_type": "higher_education_diploma",
                                            "holder_ref": "JL-00000000", "data": DIPLOMA})
    assert r.status_code == 404
