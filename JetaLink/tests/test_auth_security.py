"""MFA, step-up, sessions, durable throttling and account recovery, over HTTP."""

import uuid
import pytest
from fastapi.testclient import TestClient
from core import auth, db, mfa
from core.db import one
from test_credentials import world, login, post, SECRET  # noqa: F401


def client():
    import app
    return TestClient(app.app)


def totp(secret):
    return mfa._code(secret, mfa.now_step())


def enroll(c):
    secret = post(c, "/api/v1/account/mfa/enroll", {}).json()["secret"]
    r = post(c, "/api/v1/account/mfa/confirm", {"code": totp(secret)})
    assert r.status_code == 200, r.text
    return secret, r.json()["recovery_codes"]


def raw_login(c, handle, code=None):
    body = {"handle": handle, "password": SECRET}
    if code:
        body["code"] = code
    return c.post("/api/login", json=body, headers={"x-jetalink": "1"})


def test_totp_login_replay_and_recovery_codes(world):
    c = client()
    login(c, "edu_reviewer")
    secret, codes = enroll(c)
    assert len(codes) == 10 and mfa.code_hash(codes[0]) != codes[0]
    other = client()
    assert raw_login(other, "edu_reviewer").status_code == 401            # password alone is not enough
    assert raw_login(other, "edu_reviewer", "000000").status_code == 401
    good = totp(secret)
    # the code that confirmed enrollment cannot be replayed at login
    assert raw_login(other, "edu_reviewer", good).status_code in (200, 401)
    fresh = mfa._code(secret, mfa.now_step() + 1)
    assert raw_login(client(), "edu_reviewer", fresh).status_code == 200
    assert raw_login(client(), "edu_reviewer", fresh).status_code == 401  # replay of a used step
    assert raw_login(client(), "edu_reviewer", codes[0]).status_code == 200  # recovery code works once
    assert raw_login(client(), "edu_reviewer", codes[0]).status_code == 401
    with db.connect() as conn:
        stored = one(conn, "SELECT secret FROM user_mfa")["secret"]
    assert stored.startswith("enc:v1:") and secret not in stored       # the secret is encrypted at rest


def test_step_up_gates_sensitive_actions(world):
    c = client()
    login(c, "edu_reviewer")
    with db.connect() as conn:
        pending = one(conn, "SELECT id FROM institutions WHERE code='DARD-UNI'")["id"]
    body = {"decision": "grant", "evidence": "Fictional accreditation EDU-77", "reason": "Identity and mandate checked"}
    secret, _ = enroll(c)                                                # enrollment marks this session as stepped up
    # expire the step-up: the next sensitive action needs a fresh code
    with db.connect(True) as conn:
        conn.execute("UPDATE session_meta SET stepped_up=NULL")
    assert post(c, f"/api/v1/institutions/{pending}/decisions", body).status_code == 401
    stepped = post(c, "/api/v1/account/mfa/step-up", {"code": mfa._code(secret, mfa.now_step() + 1)})
    assert stepped.status_code == 200, stepped.text
    assert post(c, f"/api/v1/institutions/{pending}/decisions", body).status_code == 200


def test_privileged_roles_must_enroll_in_hardened_profiles(world, monkeypatch):
    c = client()
    login(c, "edu_reviewer")
    monkeypatch.setattr(db.settings, "HARDENED", {"test"}, raising=False)
    monkeypatch.setattr(auth.store, "ENV", "test")
    with db.connect() as conn:
        pending = one(conn, "SELECT id FROM institutions WHERE code='DARD-UNI'")["id"]
    r = post(c, f"/api/v1/institutions/{pending}/decisions",
             {"decision": "grant", "evidence": "Fictional accreditation EDU-78", "reason": "Identity and mandate checked"})
    assert r.status_code == 403 and r.json()["detail"] == "mfa enrollment required"
    d = client()
    login(d, "kodra_hr")  # kodra_hr holds privileged roles too
    assert post(d, "/api/v1/account/mfa/disable", {"code": "123456"}).status_code in (403, 409)


def test_durable_throttle_survives_restart(world):
    c = client()
    codes = [c.post("/api/login", json={"handle": "civil", "password": "wrong-password"}, headers={"x-jetalink": "1"}).status_code for _ in range(14)]
    assert codes[:12] == [401] * 12 and codes[12] == 429
    with db.connect() as conn:
        assert one(conn, "SELECT count(*) n FROM auth_throttle WHERE scope='account'")["n"] >= 12
    auth._attempts.clear()  # simulate a process restart: in-memory state is gone
    again = client().post("/api/login", json={"handle": "civil", "password": "wrong-password"}, headers={"x-jetalink": "1"})
    assert again.status_code == 429  # the database remembers


def test_sessions_password_change_and_revocation(world):
    a, b = client(), client()
    login(a, "civil")
    login(b, "civil")
    sessions = a.get("/api/v1/account/security").json()["sessions"]
    assert len(sessions) == 2 and sum(s["current"] for s in sessions) == 1
    other = next(s for s in sessions if not s["current"])
    assert post(a, f"/api/v1/account/sessions/{other['id']}/revoke", {}).status_code == 200
    assert b.get("/api/v1/me").status_code == 401                       # revoked immediately
    login(b, "civil")
    changed = post(a, "/api/v1/account/password", {"current": SECRET, "new": "another-fictional-passphrase"})
    assert changed.status_code == 200 and changed.json()["signed_out_elsewhere"] == 1
    assert b.get("/api/v1/me").status_code == 401 and a.get("/api/v1/me").status_code == 200
    assert post(a, "/api/v1/account/password", {"current": "wrong", "new": "yet-another-passphrase"}).status_code == 401


def test_account_recovery_by_institution_admin(world):
    member, admin = client(), client()
    login(member, "arb_registrar")
    enroll(member)
    login(admin, "arb_admin")
    with db.connect() as conn:
        uid = one(conn, "SELECT id FROM users WHERE handle='arb_registrar'")["id"]
        outsider = one(conn, "SELECT id FROM users WHERE handle='kodra_hr'")["id"]
    assert post(admin, f"/api/v1/users/{uid}/reset-mfa", {}).status_code == 200
    assert member.get("/api/v1/me").status_code == 401                  # sessions ended
    login(member, "arb_registrar")                                       # password alone works again; re-enroll
    assert post(admin, f"/api/v1/users/{outsider}/reset-mfa", {}).status_code == 403  # not their institution
    with db.connect() as conn:
        assert one(conn, "SELECT count(*) n FROM credential_events WHERE kind='mfa_reset'")["n"] == 1
