"""Integration tests against the REAL Compellio Registry and local chain (Docker).

Run with TEST_LIVE=1 after `python start_registry.py`. Nothing is mocked except where a
failure is injected on purpose and the real Registry is still used to check the result.
"""

import json
import os
import uuid
import httpx
import pytest
from core import anchoring, credentials as cr, db, service as svc, settings
from core.db import one
import registry_client as reg
from test_credentials import world, refused, issue_args, World  # noqa: F401

pytestmark = pytest.mark.skipif(os.getenv("TEST_LIVE") != "1", reason="requires the local Compellio Registry (Docker)")


@pytest.fixture()
def live(world, monkeypatch):
    reg.status()  # fails loudly when the Registry or chain is down
    monkeypatch.setattr(db, "MODE", "live")
    monkeypatch.setattr(anchoring, "BACKOFF", 0)
    with db.connect(True) as c:
        c.execute("UPDATE credential_types SET profile_tar=NULL,profile_checksum=NULL")  # register real TAR Profiles
    return world


def drain():
    for _ in range(6):
        if not anchoring.run_once():
            break


def issue_civil(world, c, event="marriage"):
    return cr.issue(*issue_args(world, c, "civil", "PRZ-CIV", "civil_status_extract",
                                dict(event=event, event_date="2020-05-05", municipality="Prizren")))


def test_issue_anchor_verify_on_chain(live):
    world = live
    with db.connect(True) as c:
        cid = issue_civil(world, c)
        assert cr.credential(c, cid)["current"] == 0
    drain()
    with db.connect(True) as c:
        cred = cr.credential(c, cid)
        assert cred["status"] == "active" and cred["current"] == 1
        job = one(c, "SELECT * FROM anchor_jobs WHERE credential=?", cid)
        assert job["state"] == "verified" and job["tar"].startswith("urn:tar:eip155.31337:")
        result = cr.verify(c, cred["public_id"], live=True)
        integrity = result["checks"]["integrity"]
        assert integrity["state"] == "verified" and integrity["registry"] == integrity["contract"]
        assert result["simulated"] is False
        # The TAR Profile is a real, registered TAR and the record points to it.
        profile = one(c, "SELECT profile_tar FROM credential_types WHERE code='civil_status_extract'")["profile_tar"]
        assert profile.startswith("urn:tar:eip155.31337:")
        assert reg.read(profile)["data"]["jetalink:personalDataOnChain"] is False
        # Personal data never reached the Registry.
        stored = reg.read(job["tar"])["data"]
        assert set(stored) == {"@context", "format", "commitment"} and "Prizren" not in json.dumps(stored)


def test_amend_keeps_history_verifiable(live):
    world = live
    with db.connect(True) as c:
        cid = cr.issue(*issue_args(world, c, "gjk_trainer", "GJK-VET", "vocational_certificate",
                                   dict(qualification="Plumber", nqf_level=3, hours=400, completed="2024-01-10")))
    drain()
    with db.connect(True) as c:
        user = world.user(c, "gjk_trainer")
        org = one(c, "SELECT org FROM institutions WHERE code='GJK-VET'")["org"]
        uid = c.execute("INSERT INTO users(handle,password,org) VALUES('gjk_ap','x',?)", (org,)).lastrowid
        c.execute("INSERT INTO user_roles VALUES(?,?,'approver')", (uid, world.inst(c, "GJK-VET")))
        cr.change(c, user, cid, dict(kind="amend", revision=cr.credential(c, cid)["revision"], reason="Hours corrected upward",
                                      data=dict(qualification="Plumber", nqf_level=3, hours=420, completed="2024-01-10")), svc.registry)
        cr.approve(c, world.user(c, "gjk_ap"), cid, cr.credential(c, cid)["revision"], True, "", svc.registry)
        assert cr.credential(c, cid)["current"] == 1  # still version 1 until the Registry confirms
    drain()
    with db.connect(True) as c:
        cred = cr.credential(c, cid)
        assert cred["current"] == 2
        v1, v2 = cr.verify(c, cred["public_id"], version=1, live=True), cr.verify(c, cred["public_id"], live=True)
        assert v1["checks"]["integrity"]["state"] == "verified" and v2["checks"]["integrity"]["state"] == "verified"
        assert v1["checks"]["validity"]["state"] == "superseded" and v2["checks"]["validity"]["state"] == "active"
        t1, t2 = (one(c, "SELECT tar FROM credential_versions WHERE credential=? AND version=?", cid, n)["tar"] for n in (1, 2))
        assert t1 == t2  # one TAR, two versions
        assert reg.read(t1)["version"] == 2 and reg.read(t1, 1)["version"] == 1


def test_lost_response_does_not_duplicate(live, monkeypatch):
    world = live
    real = reg.anchor_body
    sent = []

    def post_then_lose(live_, body, version, prior=None):
        row = real(live_, body, version, prior)  # the write really happens on the chain
        sent.append(row["id"])
        raise httpx.ReadTimeout("response lost")

    with db.connect(True) as c:
        cid = issue_civil(world, c, "birth")
    monkeypatch.setattr(reg, "anchor_body", post_then_lose)
    job = anchoring._claim()
    assert anchoring.process(job) == "failed" and len(sent) == 1
    monkeypatch.setattr(reg, "anchor_body", real)
    drain()  # recovery finds the existing TAR and adopts it
    with db.connect(True) as c:
        job = one(c, "SELECT * FROM anchor_jobs WHERE credential=?", cid)
        assert job["state"] == "verified" and job["tar"] == sent[0]
        commitment = job["commitment"]
        assert len(reg.find_by_commitment(commitment)) == 1  # exactly one TAR was ever deployed
        assert cr.credential(c, cid)["status"] == "active"


def test_registry_outage_then_recovery(live, monkeypatch):
    world = live
    with db.connect(True) as c:
        cid = issue_civil(world, c, "birth")
    good = reg.TAR
    monkeypatch.setattr(reg, "TAR", "http://127.0.0.1:9/api/v1/TAR")
    for _ in range(3):
        anchoring.run_once()  # an outage lasting several passes must not escalate on its own
    with db.connect() as c:
        job = one(c, "SELECT state,attempts FROM anchor_jobs WHERE credential=?", cid)
        assert job["state"] == "failed" and job["attempts"] == 3
        assert cr.credential(c, cid)["current"] == 0
    monkeypatch.setattr(reg, "TAR", good)
    drain()
    with db.connect() as c:
        assert one(c, "SELECT state FROM anchor_jobs WHERE credential=?", cid)["state"] == "verified"
        assert cr.credential(c, cid)["current"] == 1
        assert one(c, "SELECT count(*) n FROM credential_versions WHERE credential=?", cid)["n"] == 1


def test_tampering_after_anchoring_is_detected(live):
    world = live
    with db.connect(True) as c:
        cid = issue_civil(world, c)
    drain()
    with db.connect(True) as c:
        cred = cr.credential(c, cid)
        v = one(c, "SELECT * FROM credential_versions WHERE credential=?", cid)
        record = cr._record(v)
        record["data"]["municipality"] = "Elsewhere"
        c.execute("UPDATE credential_versions SET record=? WHERE id=?", (cr.crypto.seal(json.dumps(record), "credential_versions.record"), v["id"]))
        assert cr.verify(c, cred["public_id"], live=True)["checks"]["integrity"]["state"] == "failed"


def test_other_network_tar_is_refused(live):
    with pytest.raises(reg.RegistryError):
        reg.read("urn:tar:eip155.1:" + "ab" * 20)
    assert reg.status()["chain"] == 31337


def test_recovery_cancel_only_before_registration(live, monkeypatch):
    world = live
    with db.connect(True) as c:
        cid = issue_civil(world, c)
        jid = one(c, "SELECT id FROM anchor_jobs WHERE credential=?", cid)["id"]
        c.execute("UPDATE anchor_jobs SET state='recovery_required' WHERE id=?", (jid,))
        refused(403, anchoring.recover, c, world.user(c, "kodra_hr"), jid, "cancel", "Not allowed here")
        anchoring.recover(c, world.user(c, "civil"), jid, "cancel", "Issued by mistake in test")
        assert cr.credential(c, cid)["status"] == "archived"
        assert one(c, "SELECT 1 FROM anchor_jobs WHERE id=?", jid) is None
        assert one(c, "SELECT count(*) n FROM credential_events WHERE kind='anchor_cancel'")["n"] == 1
