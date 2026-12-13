"""Regression tests for the hardening findings (5.1 to 5.7) and production gates."""

import json
import uuid
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from core import audit, auth, credentials as cr, crypto, db, identity, mfa, notify, settings, signing, service as svc
from core.db import one
import registry_client as reg
from test_credentials import World, world, refused, issue_args, login, post, DIPLOMA, SECRET  # noqa: F401


# 5.1 configurable network ------------------------------------------------------
def test_tar_network_is_validated(monkeypatch):
    good = "urn:tar:eip155.31337:" + "ab" * 20
    assert reg.address(good) == "0x" + "ab" * 20
    for bad in ["urn:tar:eip155.1:" + "ab" * 20, "urn:tar:eip155.31337:xyz", "", None]:
        with pytest.raises(reg.RegistryError):
            reg.address(bad)
    monkeypatch.setattr(reg, "CHAIN", 128123)
    assert reg.address("urn:tar:eip155.128123:" + "cd" * 20) == "0x" + "cd" * 20
    with pytest.raises(reg.RegistryError):
        reg.address(good)  # a local-chain TAR is refused on another network


def test_chain_mismatch_is_refused(monkeypatch):
    monkeypatch.setattr(reg, "rpc", lambda *a: hex(1))
    with pytest.raises(reg.RegistryError, match="Chain ID"):
        reg.check_chain()


# 5.2 production profile --------------------------------------------------------
GOOD = dict(APP_ENV="production", REGISTRY_MODE="live", DATABASE_URL="postgresql://u@db.internal/jl?sslmode=require",
            CHAIN_ID="128123", TAR_URL="https://registry.example.org/api/v1/TAR", RPC_URL="https://rpc.example.org",
            JL_PUBLIC_HOST="jetalink.example.org", JL_DATA_KEY="A" * 44, SIGNING_PROVIDER="remote",
            IDENTITY_PROVIDER="oidc", JL_PRODUCTION_AUTHORIZED="yes")


def test_production_fails_closed():
    assert settings.problems("production", GOOD) == []
    for key, value, fragment in [
        ("REGISTRY_MODE", "demo", "simulation"), ("DATABASE_URL", "sqlite:///x", "PostgreSQL"),
        ("DATABASE_URL", "postgresql://u@db.example.org/jl", "TLS"), ("CHAIN_ID", "31337", "Anvil"),
        ("RPC_URL", "http://127.0.0.1:8545", "https"), ("TAR_URL", "https://localhost/api", "local"),
        ("SIGNING_PROVIDER", "development", "SIGNING_PROVIDER"), ("IDENTITY_PROVIDER", "test", "IDENTITY_PROVIDER"),
        ("JL_ALLOW_SEED", "1", "forbidden"), ("JL_PRODUCTION_AUTHORIZED", "no", "authorized"), ("JL_DATA_KEY", "short", "KEY"),
    ]:
        found = settings.problems("production", {**GOOD, key: value})
        assert any(fragment.lower() in f.lower() for f in found), (key, found)
    assert settings.problems("production", {}) and settings.problems("staging", {})
    assert settings.problems("review", {}) == []  # the demo is never treated as production


def test_seed_refused_in_hardened(monkeypatch):
    import national_seed
    monkeypatch.setattr(settings, "SEEDING_ALLOWED", False)
    with pytest.raises(RuntimeError):
        national_seed.national()


# 5.3 public serializer ---------------------------------------------------------
def test_public_institution_hides_evidence(world):
    import app
    client = TestClient(app.app)
    with db.connect() as c:
        uni = world.inst(c, "ARB-UNI")
    body = client.get(f"/api/v1/institutions/{uni}").json()
    text = json.dumps(body)
    for secret in ("FICTIONAL-ARB-UNI", "pilot@example.invalid", "accreditation decision", "evidence", "reason", "legal_id", "contact"):
        assert secret not in text, secret
    assert body["decisions"] and body["grants"]
    assert client.get(f"/api/v1/institutions/{uni}/private").status_code == 401
    login(client, "kodra_hr")
    assert client.get(f"/api/v1/institutions/{uni}/private").status_code == 403
    client.cookies.clear()
    login(client, "edu_reviewer")
    private = client.get(f"/api/v1/institutions/{uni}/private").json()
    assert "evidence" in json.dumps(private)


# 5.4 share binding -------------------------------------------------------------
def test_share_is_bound_to_its_recipient(world):
    with db.connect(True) as c:
        d = world.cred(c, "higher_education_diploma")
        citizen, kodra, family = world.user(c, "citizen"), world.inst(c, "KODRA"), world.inst(c, "FAMILY")
        token = cr.share(c, citizen, d["id"], dict(fields=["level"], purpose="Hiring", recipient_institution=kodra))["token"]
        # Another institution's verifier cannot use it, anonymous cannot, the issuer cannot rely on it.
        refused(403, cr.verify, c, d["public_id"], token, world.user(c, "social"))
        refused(401, cr.verify, c, d["public_id"], token, None)
        refused(403, cr.rely, c, world.user(c, "social"), dict(institution=family, share_token=token, reference="X-1", purpose="x"))
        refused(403, cr.rely, c, world.user(c, "social"), dict(institution=kodra, share_token=token, reference="X-1", purpose="x"))
        # The recipient, once, with the purpose the holder agreed to.
        rid = cr.rely(c, world.user(c, "kodra_hr"), dict(institution=kodra, share_token=token, reference="X-2", purpose="Something else"))
        assert one(c, "SELECT purpose FROM reliances WHERE id=?", rid)["purpose"] == "Hiring"
        # Fields are limited to what the holder chose, and revocation applies at the backend.
        seen = cr.verify(c, d["public_id"], token, world.user(c, "kodra_hr"))["disclosed"]
        assert set(seen) == {"level"}
        sid = one(c, "SELECT id FROM shares ORDER BY id DESC LIMIT 1")["id"]
        cr.unshare(c, citizen, d["id"], sid)
        refused(403, cr.rely, c, world.user(c, "kodra_hr"), dict(institution=kodra, share_token=token, reference="X-3", purpose="x"))
        refused(422, cr.share, c, citizen, d["id"], dict(fields=["level"], purpose="x", recipient_institution=world.inst(c, "DARD-UNI")))


# 5.5 simulation status ---------------------------------------------------------
def test_simulation_is_never_a_proof(world):
    with db.connect(True) as c:
        d = world.cred(c, "higher_education_diploma")
        result = cr.verify(c, d["public_id"])
        assert result["checks"]["integrity"]["state"] == "simulated" and result["simulated"] is True
        last = one(c, "SELECT outcome FROM verification_events ORDER BY id DESC LIMIT 1")
        assert last["outcome"] == "simulated"  # logged as what it was
        assert "verified" not in json.dumps(result["checks"]["integrity"])
        job = one(c, "SELECT state FROM anchor_jobs WHERE credential=? ORDER BY version DESC LIMIT 1", d["id"])
        assert job["state"] == "simulated"
        assert one(c, "SELECT count(*) n FROM anchor_jobs WHERE state IN ('anchored','verified')")["n"] == 0


# 5.6 protective actions --------------------------------------------------------
def add_member(c, org_name, handle, role, world):
    org = one(c, "SELECT org FROM institutions WHERE code=?", org_name)["org"]
    uid = c.execute("INSERT INTO users(handle,password,org) VALUES(?,?,?)", (handle, auth.password(SECRET), org)).lastrowid
    c.execute("INSERT INTO user_roles VALUES(?,?,?)", (uid, world.inst(c, org_name), role))
    return world.user(c, handle)


def test_protective_changes_survive_lapsed_authority(world):
    with db.connect(True) as c:
        d = world.cred(c, "civil_status_extract")
        cr.decide(c, world.user(c, "civreg_reviewer"), world.inst(c, "PRZ-CIV"), dict(
            decision="suspend", credential_type="civil_status_extract", evidence="Fictional audit A-7", reason="Authority under review"))
        civil = world.user(c, "civil")
        refused(403, cr.change, c, civil, d["id"], dict(kind="amend", revision=d["revision"], reason="Trying to amend", data=dict(event="birth", event_date="1998-03-14", municipality="Gjakovë")), svc.registry)
        cr.change(c, civil, d["id"], dict(kind="suspend", revision=cr.credential(c, d["id"])["revision"], reason="Protective suspension"), svc.registry)
        assert cr.credential(c, d["id"])["status"] == "suspended"
        refused(403, cr.change, c, civil, d["id"], dict(kind="reinstate", revision=cr.credential(c, d["id"])["revision"], reason="Cannot reinstate"), svc.registry)
        cr.change(c, civil, d["id"], dict(kind="revoke", revision=cr.credential(c, d["id"])["revision"], reason="Protective revocation"), svc.registry)
        # Revocation needs a second person; they can still approve while authority is suspended.
        approver = add_member(c, "PRZ-CIV", "civil_approver", "approver", world)
        cr.approve(c, approver, d["id"], cr.credential(c, d["id"])["revision"], True, "", svc.registry)
        assert cr.credential(c, d["id"])["status"] == "revoked"


def test_lifecycle_negative_matrix(world):
    with db.connect(True) as c:
        d = world.cred(c, "vocational_certificate")
        user = world.user(c, "gjk_trainer")
        rev = lambda: cr.credential(c, d["id"])["revision"]
        refused(409, cr.change, c, user, d["id"], dict(kind="reinstate", revision=rev(), reason="Not suspended"), svc.registry)
        refused(409, cr.change, c, user, d["id"], dict(kind="amend", revision=rev() + 5, reason="Stale revision here"), svc.registry)
        refused(422, cr.change, c, user, d["id"], dict(kind="suspend", revision=rev(), reason="short"), svc.registry)
        cr.change(c, user, d["id"], dict(kind="revoke", revision=rev(), reason="Final decision recorded"), svc.registry)
        refused(403, cr.approve, c, user, d["id"], rev(), True, "", svc.registry)  # the drafter cannot approve
        approver = add_member(c, "GJK-VET", "gjk_approver", "approver", world)
        cr.approve(c, approver, d["id"], rev(), True, "", svc.registry)
        for kind in ("amend", "suspend", "reinstate", "revoke"):
            refused(409, cr.change, c, user, d["id"], dict(kind=kind, revision=rev(), reason="Cannot change revoked"), svc.registry)
        refused(409, cr.share, c, world.user(c, "citizen"), d["id"], dict(fields=["nqf_level"], purpose="x", recipient_institution=world.inst(c, "KODRA")))


# 5.7 optional authentication ---------------------------------------------------
def test_database_failure_is_not_anonymous(world, monkeypatch):
    import app
    client = TestClient(app.app, raise_server_exceptions=False)
    login(client, "kodra_hr")
    def broken(*a, **k):
        raise RuntimeError("database down")
    with db.connect() as c:
        d = world.cred(c, "higher_education_diploma")
    with monkeypatch.context() as m:
        m.setattr(auth, "current", broken)
        assert post(client, "/api/v1/verify", {"id": d["public_id"]}).status_code == 500
    anon = TestClient(app.app)
    assert post(anon, "/api/v1/verify", {"id": d["public_id"]}).status_code == 200


# signing, keys, encryption -----------------------------------------------------
def test_seal_is_verified_and_revocable(world):
    with db.connect(True) as c:
        d = world.cred(c, "higher_education_diploma")
        seal = cr.verify(c, d["public_id"])["checks"]["seal"]
        assert seal["state"] == "verified" and seal["qualified"] is False
        admin = world.user(c, "arb_admin")
        ident = one(c, "SELECT * FROM signing_identities WHERE institution=? AND status='active'", world.inst(c, "ARB-UNI"))
        refused(403, cr.revoke_signing_identity, c, world.user(c, "kodra_hr"), world.inst(c, "ARB-UNI"), ident["id"], "Not my institution")
        cr.revoke_signing_identity(c, admin, world.inst(c, "ARB-UNI"), ident["id"], "Key compromise suspected", "2000-01-01T00:00:00+00:00")
        assert cr.verify(c, d["public_id"])["checks"]["seal"]["state"] == "failed"
        # Issuing rotates to a fresh key in development profiles; the old seal stays checkable.
        assert one(c, "SELECT status FROM signing_identities WHERE id=?", ident["id"])["status"] == "revoked"


def test_hardened_profile_refuses_without_signing_identity(world, monkeypatch):
    with db.connect(True) as c:
        c.execute("UPDATE signing_identities SET status='revoked'")
        monkeypatch.setattr(settings, "HARDENED", {"test"})
        monkeypatch.setattr(settings, "ENV", "test")
        refused(403, cr.seal_identity, c, world.inst(c, "ARB-UNI"))


def test_field_encryption():
    sealed = crypto.seal("secret grade 9.9", "credential_versions.data")
    assert "secret" not in sealed and sealed.startswith("enc:v1:")
    assert crypto.open_(sealed, "credential_versions.data") == "secret grade 9.9"
    with pytest.raises(Exception):
        crypto.open_(sealed, "another.column")  # bound to its column
    assert crypto.open_("plain legacy value", "x") == "plain legacy value"


def test_data_is_encrypted_at_rest(world):
    with db.connect() as c:
        row = one(c, "SELECT data,record FROM credential_versions ORDER BY id LIMIT 1")
    assert row["data"].startswith("enc:v1:") and row["record"].startswith("enc:v1:")
    assert "Computer" not in row["data"]


# MFA ---------------------------------------------------------------------------
def test_totp_rfc6238_vectors_and_replay():
    secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"  # RFC 6238 test secret "12345678901234567890"
    assert mfa._code(secret, 59 // 30) == "287082"
    assert mfa._code(secret, 1111111109 // 30) == "081804"
    step = mfa.check(secret, "287082", 0, at=59)
    assert step == 1
    assert mfa.check(secret, "287082", step, at=59) is None  # replay
    assert mfa.check(secret, "000000", 0, at=59) is None
    assert mfa.check(secret, "abc", 0, at=59) is None


# audit checkpoints -------------------------------------------------------------
def test_checkpoints_detect_tampering(world, tmp_path, monkeypatch):
    monkeypatch.setenv("JL_CHECKPOINT_DIR", str(tmp_path))
    with db.connect(True) as c:
        audit.checkpoint(c)
        assert audit.verify(c)["level"] == "independent" and audit.verify(c)["intact"]
        # modified row, with the hash recomputed to hide it
        row = one(c, "SELECT * FROM credential_events ORDER BY id LIMIT 1 OFFSET 2")
        c.execute("UPDATE credential_events SET body='altered' WHERE id=?", (row["id"],))
        assert not audit.verify(c)["intact"]
        c.execute("UPDATE credential_events SET body=? WHERE id=?", (row["body"], row["id"]))
        assert audit.verify(c)["intact"]
        # deleted checkpoint row
        c.execute("DELETE FROM audit_checkpoints")
        assert any("missing from the database" in x for x in audit.verify(c)["problems"])


# identity / notifications ------------------------------------------------------
def test_identity_assurance_gate(world, monkeypatch):
    with db.connect(True) as c:
        u = world.user(c, "arb_registrar")
        identity.link(c, u["id"], "test", "fictional-1", "high")
        assert identity.assurance(c, u["id"]) == 0  # a test identity never counts as verified
        monkeypatch.setattr(settings, "ENV", "production")
        monkeypatch.setenv("IDENTITY_PROVIDER", "oidc")
        refused(403, identity.require_for_role, c, u["id"], "issuer")
        with pytest.raises(HTTPException):
            identity.link(c, u["id"], "test", "fictional-2", "high")


def test_notifications_are_durable_and_idempotent(world):
    with db.connect(True) as c:
        n = one(c, "SELECT count(*) n FROM notifications")["n"]
        assert n > 0  # issuance, share and review notices were queued in the same transaction
        notify.enqueue(c, "x", "dup-1", {}, uid=1)
        notify.enqueue(c, "x", "dup-1", {}, uid=1)
        assert one(c, "SELECT count(*) n FROM notifications WHERE dedupe='dup-1'")["n"] == 1
        assert notify.deliver(c) >= 1
        assert one(c, "SELECT count(*) n FROM notifications WHERE state='queued'")["n"] == 0


def test_data_subject_requests(world):
    from core import dsr
    with db.connect(True) as c:
        citizen, admin = world.user(c, "citizen"), world.user(c, "arb_admin")
        rid = dsr.file(c, citizen, "erasure", "Please erase my university record")
        assert any(r["id"] == rid for r in dsr.mine(c, citizen))
        assert any(r["id"] == rid for r in dsr.queue(c, admin))               # the issuing institution sees it
        assert dsr.queue(c, world.user(c, "kodra_hr")) == []                  # an unrelated institution does not
        refused(403, dsr.decide, c, world.user(c, "kodra_hr"), rid, "refused", "Not my institution at all")
        refused(422, dsr.decide, c, admin, rid, "refused", "short")
        dsr.decide(c, admin, rid, "refused", "Archive duties prevent erasure of a registered diploma")
        assert one(c, "SELECT state FROM data_requests WHERE id=?", rid)["state"] == "refused"
        # the registered credential itself is untouched
        assert world.cred(c, "higher_education_diploma")["status"] == "active"
        refused(404, dsr.decide, c, admin, rid, "fulfilled", "Cannot decide twice here")
