"""Versioned credential API (/api/v1). Documented in OpenAPI at /docs outside pilot."""

import json
from typing import Annotated, Any, Literal
from uuid import UUID
from fastapi import APIRouter, Depends, Header, HTTPException, Path, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from core import anchoring, audit, auth, dsr, credentials as cr, db as store, notify, service as svc, settings
from core.db import connect, many, need, one

router = APIRouter(prefix="/api/v1")
Code = Annotated[str, Field(pattern=r"^[a-z0-9_]{3,48}$")]
Id = Annotated[int, Field(strict=True, gt=0)]
Line = Annotated[str, Field(min_length=2, max_length=160)]
Reason = Annotated[str, Field(min_length=8, max_length=600)]
Day = Annotated[str, Field(pattern=r"^\d{4}-\d{2}-\d{2}$")]


class Form(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class NewInstitution(Form):
    code: Annotated[str, Field(pattern=r"^[A-Z0-9-]{3,24}$")]
    name: Line
    kind: Code
    municipality: Line
    legal_id: Line
    contact: Line
    parent: Id | None = None
    evidence: Annotated[str, Field(max_length=600)] = ""


class Decision(Form):
    decision: Literal["grant", "reject", "suspend", "reinstate", "revoke", "archive"]
    credential_type: Code | None = None
    evidence: Annotated[str, Field(min_length=8, max_length=600)]
    reason: Reason
    valid_until: Day | None = None


class RoleGrant(Form):
    uid: Id
    role: Literal["inst_admin", "issuer", "approver", "verifier", "auditor"]


class Issue(Form):
    institution: Id
    credential_type: Code
    holder_ref: Annotated[str, Field(pattern=r"^JL-[0-9A-F]{8}$")]
    data: dict[str, Any]
    template: Id | None = None
    effective: Day | None = None
    reason: Annotated[str, Field(max_length=600)] = ""


class Change(Form):
    kind: Literal["amend", "suspend", "reinstate", "revoke"]
    revision: Annotated[int, Field(strict=True, ge=0)]
    reason: Reason
    data: dict[str, Any] | None = None
    effective: Day | None = None


class Approval(Form):
    revision: Annotated[int, Field(strict=True, ge=0)]
    accept: bool
    note: Annotated[str, Field(max_length=600)] = ""


class Template(Form):
    institution: Id
    credential_type: Code
    name: Line
    fixed: dict[str, Any]


class Share(Form):
    fields: Annotated[list[Code], Field(min_length=1, max_length=12)]
    purpose: Line
    recipient_institution: Id
    days: Annotated[int, Field(strict=True, ge=1, le=cr.SHARE_DAYS)] = 7


class Request_(Form):
    kind: Literal["correction", "suspicious"]
    body: Annotated[str, Field(min_length=8, max_length=1500)]


class VerifyQuery(Form):
    id: Annotated[str, Field(pattern=r"^JLC-[0-9A-F]{12}$")]
    version: Annotated[int, Field(strict=True, gt=0)] | None = None
    share: Annotated[str, Field(min_length=20, max_length=64)] | None = None


class Reliance(Form):
    institution: Id
    share_token: Annotated[str, Field(min_length=20, max_length=64)]
    reference: Line
    purpose: Line


class ReviewAct(Form):
    action: Literal["acknowledge", "resolve"]
    outcome: Literal["maintained", "changed", "withdrawn"] | None = None
    reason: Annotated[str, Field(max_length=600)] = ""


def mutation(request: Request, idempotency_key: UUID = Header()):
    with connect(True) as db:
        u = auth.current(db, request)
        store.set_actor(db, u["id"])
        if store.ENV == "review":
            auth.limit("actor", u["id"], 30)
        db.execute("INSERT INTO requests VALUES(?,?)", (u["id"], str(idempotency_key)))
        yield db, u


def sensitive(request: Request, idempotency_key: UUID = Header()):
    """Like mutation, plus a recent second factor (see auth.require_step_up)."""
    with connect(True) as db:
        u = auth.current(db, request)
        store.set_actor(db, u["id"])
        auth.require_step_up(db, request, u)
        if store.ENV == "review":
            auth.limit("actor", u["id"], 30)
        db.execute("INSERT INTO requests VALUES(?,?)", (u["id"], str(idempotency_key)))
        yield db, u


def reader(request: Request):
    with connect() as db:
        u = auth.current(db, request)
        store.set_actor(db, u["id"])
        yield db, u


def optional_user(db, request):
    """No session cookie, or an expired one, means an anonymous visitor.
    Any other failure (database, programming error) propagates as a server error."""
    if not request.cookies.get(auth.SESSION):
        return None
    try:
        return auth.current(db, request)
    except HTTPException as error:
        if error.status_code == 401:
            return None
        raise


# ---------------------------------------------------------------- catalog


@router.get("/catalog", tags=["catalog"])
def catalog():
    with connect() as db:
        rows, _ = cr.types(db)
        return [
            dict(code=r["code"], version=r["version"], digest=r["digest"], profile_tar=r["profile_tar"],
                 **{k: r["definition"][k] for k in ("names", "category", "issuer_kinds", "authority_kinds",
                                                     "approval", "validity_months", "fields", "recognition", "legal_refs",
                                                     "legal_status", "retention")})
            for r in rows
        ]


@router.get("/me", tags=["access"])
def me(request: Request):
    with connect() as db:
        u = auth.current(db, request)
        store.set_actor(db, u["id"])
        return {"user": u, "roles": cr.roles(db, u["id"])}


# ---------------------------------------------------------------- institutions


@router.get("/institutions", tags=["institutions"])
def institutions():
    """Public register: who exists and what each institution is authorized to issue."""
    with connect() as db:
        rows = many(db, "SELECT id,code,name,kind,municipality,parent,status,fictional,updated FROM institutions ORDER BY name")
        grants = many(db, "SELECT institution,credential_type,status,valid_until FROM grants")
        for r in rows:
            r["grants"] = [g for g in grants if g["institution"] == r["id"]]
        return rows


@router.get("/institutions/{iid}", tags=["institutions"])
def institution(iid: int, request: Request):
    """Public view: identity, status, grants and who decided what, never evidence,
    reasons, legal identifiers or contact data. Authorized users get the full record
    from /institutions/{id}/private."""
    with connect() as db:
        return cr.public_institution(db, iid)


@router.get("/institutions/{iid}/private", tags=["institutions"])
def institution_private(iid: int, ctx=Depends(reader)):
    db, u = ctx
    need(cr.can_see_institution_record(db, u, iid), "forbidden")
    row = cr.institution_view(db, iid)
    row.pop("org", None)
    return row


@router.post("/institutions", tags=["institutions"])
def register(data: NewInstitution, ctx=Depends(sensitive)):
    db, u = ctx
    return {"id": cr.register_institution(db, u, data.model_dump())}


@router.post("/institutions/{iid}/signing-identities", tags=["signing"])
def new_identity(iid: int, ctx=Depends(sensitive)):
    db, u = ctx
    return {"id": cr.create_signing_identity(db, u, iid)}


class Revocation(Form):
    reason: Reason
    compromised_at: Annotated[str, Field(pattern=r"^\d{4}-\d{2}-\d{2}T[\d:+.Z-]+$")] | None = None


@router.post("/institutions/{iid}/signing-identities/{sid}/revoke", tags=["signing"])
def revoke_identity(iid: int, sid: int, data: Revocation, ctx=Depends(sensitive)):
    db, u = ctx
    cr.revoke_signing_identity(db, u, iid, sid, data.reason, data.compromised_at)
    return {"ok": True}


@router.get("/institutions/{iid}/signing-identities", tags=["signing"])
def identities(iid: int, ctx=Depends(reader)):
    db, u = ctx
    need(cr.has(db, u, iid, "inst_admin", "auditor"), "forbidden")
    return many(db, "SELECT id,provider,public_key,qualified,status,created,revoked,revocation_reason FROM signing_identities WHERE institution=? ORDER BY id DESC", iid)


@router.post("/institutions/{iid}/decisions", tags=["institutions"])
def decide(iid: int, data: Decision, ctx=Depends(sensitive)):
    db, u = ctx
    return {"decision": cr.decide(db, u, iid, data.model_dump())}


@router.get("/institutions/{iid}/members", tags=["institutions"])
def members(iid: int, ctx=Depends(reader)):
    db, u = ctx
    inst = cr.institution(db, iid)
    need(cr.has(db, u, iid, "inst_admin") or any(cr.has(db, u, a, "inst_admin") for a in cr.ancestors(db, iid)[1:]), "forbidden")
    people = many(db, "SELECT id,handle,enabled FROM users WHERE org=? ORDER BY handle", inst["org"])
    for p in people:
        p["roles"] = [r["role"] for r in many(db, "SELECT role FROM user_roles WHERE uid=? AND institution=?", p["id"], iid)]
    return people


@router.post("/institutions/{iid}/roles", tags=["institutions"])
def role(iid: int, data: RoleGrant, ctx=Depends(sensitive)):
    db, u = ctx
    cr.assign_role(db, u, iid, data.uid, data.role)
    cr.event(db, u, None, iid, "role_granted", {"uid": data.uid, "role": data.role})
    return {"ok": True}


# ---------------------------------------------------------------- credentials


@router.get("/credentials", tags=["credentials"])
def listing(institution: int, ctx=Depends(reader)):
    db, u = ctx
    need(cr.can_read(db, u, institution), "forbidden")
    rows = many(
        db,
        """SELECT c.id,c.public_id,c.credential_type,c.type_version,c.status,c.current,c.revision,c.updated,
        p.name AS holder,p.ref AS holder_ref,v.expires,v.effective,
        EXISTS(SELECT 1 FROM credential_drafts d WHERE d.credential=c.id) AS waiting,
        (SELECT drafted_by FROM credential_drafts d WHERE d.credential=c.id) AS drafter
        FROM credentials c JOIN people p ON p.id=c.holder
        LEFT JOIN credential_versions v ON v.credential=c.id AND v.version=c.current
        WHERE c.institution=? ORDER BY c.updated DESC""",
        institution,
    )
    for r in rows:
        r["state"] = cr.state(r, r) if r["current"] else r["status"]
    return rows


@router.post("/credentials", tags=["credentials"])
def issue(data: Issue, ctx=Depends(mutation)):
    db, u = ctx
    return {"id": cr.issue(db, u, data.model_dump(), svc.registry)}


@router.get("/credentials/{cid}", tags=["credentials"])
def detail(cid: int, ctx=Depends(reader)):
    db, u = ctx
    return cr.detail(db, u, cid)


@router.post("/credentials/{cid}/changes", tags=["credentials"])
def change(cid: int, data: Change, ctx=Depends(mutation)):
    db, u = ctx
    return cr.change(db, u, cid, data.model_dump(), svc.registry)


@router.post("/credentials/{cid}/approval", tags=["credentials"])
def approval(cid: int, data: Approval, ctx=Depends(mutation)):
    db, u = ctx
    cr.approve(db, u, cid, data.revision, data.accept, data.note, svc.registry)
    return {"ok": True}


@router.get("/templates", tags=["credentials"])
def templates(institution: int, ctx=Depends(reader)):
    db, u = ctx
    need(cr.can_read(db, u, institution), "forbidden")
    rows = many(db, "SELECT * FROM templates WHERE institution=? ORDER BY name", institution)
    for r in rows:
        r["fixed"] = json.loads(r["fixed"])
    return rows


@router.post("/templates", tags=["credentials"])
def template(data: Template, ctx=Depends(mutation)):
    db, u = ctx
    need(cr.has(db, u, data.institution, "inst_admin"), "forbidden")
    t = cr.ctype(db, data.credential_type)
    inst = cr.institution(db, data.institution)
    need(inst["kind"] in t["definition"]["issuer_kinds"], "this institution kind cannot issue this type", 403)
    keys = {f["key"]: f for f in t["definition"]["fields"]}
    need(data.fixed and set(data.fixed) <= set(keys), "field", 422)
    # Each fixed value must itself be valid. Required fields left open stay required at issue.
    probe = {k: v for k, v in data.fixed.items()}
    for k, f in keys.items():
        if f.get("required") and k not in probe:
            probe[k] = {"string": "xx", "integer": f.get("min", 1), "boolean": True,
                        "enum": (f.get("options") or [""])[0], "date": "2000-01-01"}[f["type"]]
    cr.validate(t["definition"], probe)
    tid = db.execute(
        "INSERT INTO templates(institution,credential_type,type_version,name,fixed,author,created) VALUES(?,?,?,?,?,?,?)",
        (data.institution, t["code"], t["version"], data.name, json.dumps(data.fixed), u["id"], store.now()),
    ).lastrowid
    cr.event(db, u, None, data.institution, "template_created", {"template": tid})
    return {"id": tid}


# ---------------------------------------------------------------- verification


@router.get("/verify/{public_id}", tags=["verification"])
def verify_public(
    request: Request,
    public_id: Annotated[str, Path(pattern=r"^JLC-[0-9A-F]{12}$")],
    version: Annotated[int | None, Query(gt=0)] = None,
):
    """Public level only. No personal data. Share tokens go in a POST body, never in a URL."""
    auth.limit("verify", request.client.host, 60)
    with connect(True) as db:
        store.open_verification(db, public_id)
        return cr.verify(db, public_id, version=version, live=store.MODE == "live")


@router.post("/verify", tags=["verification"])
def verify(data: VerifyQuery, request: Request):
    auth.limit("verify", request.client.host, 60)
    with connect(True) as db:
        viewer = optional_user(db, request)
        if viewer:
            store.set_actor(db, viewer["id"])
        store.open_verification(db, data.id)
        return cr.verify(db, data.id, share_token=data.share, viewer=viewer,
                         version=data.version, live=store.MODE == "live")


# ---------------------------------------------------------------- holder


@router.get("/wallet", tags=["holder"])
def wallet(ctx=Depends(reader)):
    db, u = ctx
    return cr.wallet(db, u)


@router.post("/wallet/{cid}/shares", tags=["holder"])
def share(cid: int, data: Share, ctx=Depends(mutation)):
    db, u = ctx
    return cr.share(db, u, cid, data.model_dump())


@router.post("/wallet/{cid}/shares/{sid}/revoke", tags=["holder"])
def unshare(cid: int, sid: int, ctx=Depends(mutation)):
    db, u = ctx
    cr.unshare(db, u, cid, sid)
    return {"ok": True}


@router.post("/wallet/{cid}/requests", tags=["holder"])
def correction(cid: int, data: Request_, ctx=Depends(mutation)):
    db, u = ctx
    return {"id": cr.request_correction(db, u, cid, data.kind, data.body)}


# ---------------------------------------------------------------- reliance and audit


@router.post("/reliances", tags=["reconciliation"])
def rely(data: Reliance, ctx=Depends(mutation)):
    db, u = ctx
    return {"id": cr.rely(db, u, data.model_dump())}


@router.get("/reliance-reviews", tags=["reconciliation"])
def reviews(ctx=Depends(reader)):
    db, u = ctx
    return cr.reviews_for(db, u)


@router.post("/reliance-reviews/{wid}", tags=["reconciliation"])
def review(wid: int, data: ReviewAct, ctx=Depends(mutation)):
    db, u = ctx
    cr.review_act(db, u, wid, data.model_dump())
    return {"ok": True}


@router.get("/audit/integrity", tags=["audit"])
def audit(ctx=Depends(reader)):
    db, u = ctx
    need(any(r["role"] in ("platform_admin", "platform_auditor", "auditor", "inst_admin") for r in cr.roles(db, u["id"])), "forbidden")
    return cr.audit_check(db)


@router.get("/registry/health", tags=["audit"])
def registry_health():
    """Separate from /api/health: the database can be up while the Registry is down."""
    import registry_client as reg

    if store.MODE != "live":
        return {"mode": "simulation", "registry": "not used", "chain": "not used"}
    try:
        return {"mode": "live", **reg.status(), "registry": "available"}
    except Exception:  # noqa: BLE001
        return {"mode": "live", "registry": "unavailable"}


# ---------------------------------------------------------------- anchoring, audit, notifications


@router.get("/anchoring/jobs", tags=["registry"])
def anchor_jobs(institution: int, ctx=Depends(reader)):
    db, u = ctx
    return anchoring.jobs(db, u, institution)


class Recovery(Form):
    action: Literal["retry", "cancel"]
    reason: Reason


@router.post("/anchoring/jobs/{jid}/recover", tags=["registry"])
def anchor_recover(jid: int, data: Recovery, ctx=Depends(sensitive)):
    db, u = ctx
    anchoring.recover(db, u, jid, data.action, data.reason)
    return {"ok": True}


@router.get("/audit/verification", tags=["audit"])
def audit_verification(ctx=Depends(reader)):
    """Independent check against the signed checkpoint log (level 'local' if none exists)."""
    db, u = ctx
    need(any(r["role"] in ("platform_admin", "platform_auditor", "auditor", "inst_admin") for r in cr.roles(db, u["id"])), "forbidden")
    return audit.verify(db)


@router.post("/audit/checkpoints", tags=["audit"])
def audit_checkpoint(ctx=Depends(sensitive)):
    db, u = ctx
    need(any(r["role"] in ("platform_admin", "platform_auditor") for r in cr.roles(db, u["id"])), "forbidden")
    return audit.checkpoint(db, svc.registry)


@router.get("/notifications", tags=["notifications"])
def notifications(ctx=Depends(reader)):
    db, u = ctx
    return notify.mine(db, u["id"])


@router.post("/notifications/{nid}/read", tags=["notifications"])
def notification_read(nid: int, ctx=Depends(mutation)):
    db, u = ctx
    notify.mark_read(db, u["id"], nid)
    return {"ok": True}


# ---------------------------------------------------------------- account security


class Code(Form):
    code: Annotated[str, Field(min_length=6, max_length=20)]


class NewPassword(Form):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False, hide_input_in_errors=True)
    current: Annotated[str, Field(min_length=1, max_length=128)]
    new: Annotated[str, Field(min_length=12, max_length=128)]


@router.get("/account/security", tags=["account"])
def account_security(request: Request, ctx=Depends(reader)):
    db, u = ctx
    return {"mfa": auth.mfa_enabled(db, u["id"]), "sessions": auth.sessions(db, request, u),
            "mfa_required": store.ENV in settings.HARDENED and auth._privileged(db, u["id"]),
            "recovery_codes_left": one(db, "SELECT count(*) AS n FROM recovery_codes WHERE uid=? AND used IS NULL", u["id"])["n"]}


@router.post("/account/mfa/enroll", tags=["account"])
def mfa_enroll(ctx=Depends(mutation)):
    db, u = ctx
    return auth.mfa_enroll(db, u)


@router.post("/account/mfa/confirm", tags=["account"])
def mfa_confirm(data: Code, request: Request, ctx=Depends(mutation)):
    db, u = ctx
    return {"recovery_codes": auth.mfa_confirm(db, request, u, data.code)}


@router.post("/account/mfa/step-up", tags=["account"])
def mfa_step_up(data: Code, request: Request, ctx=Depends(mutation)):
    db, u = ctx
    auth.step_up(db, request, u, data.code)
    return {"ok": True}


@router.post("/account/mfa/disable", tags=["account"])
def mfa_disable(data: Code, ctx=Depends(mutation)):
    db, u = ctx
    auth.mfa_disable(db, u, data.code)
    return {"ok": True}


@router.post("/account/sessions/{sid}/revoke", tags=["account"])
def session_revoke(sid: Annotated[str, Path(pattern=r"^[0-9a-f]{12}$")], request: Request, ctx=Depends(mutation)):
    db, u = ctx
    auth.revoke_session(db, request, u, sid)
    return {"ok": True}


@router.post("/account/password", tags=["account"])
def password_change(data: NewPassword, request: Request, ctx=Depends(mutation)):
    db, u = ctx
    return {"signed_out_elsewhere": auth.change_password(db, request, u, data.current, data.new)}


@router.post("/users/{uid}/reset-mfa", tags=["account"])
def reset_mfa(uid: int, ctx=Depends(sensitive)):
    """Recovery for a member who lost their device and recovery codes. The institution's
    administrator acts after step-up; the event is written to the audit chain."""
    db, u = ctx
    member = one(db, "SELECT id,org FROM users WHERE id=?", uid)
    need(member, "missing", 404)
    inst = one(db, "SELECT id FROM institutions WHERE org=?", member["org"])
    need(inst and cr.has(db, u, inst["id"], "inst_admin") and uid != u["id"], "forbidden")
    ended = auth.reset_member_mfa(db, u, uid)
    cr.event(db, u, None, inst["id"], "mfa_reset", {"member": uid, "sessions_ended": ended})
    return {"sessions_ended": ended}


# ---------------------------------------------------------------- data-subject requests


class DataRequest(Form):
    kind: Literal["access", "erasure", "restriction", "objection", "rectification"]
    body: Annotated[str, Field(min_length=8, max_length=1500)]


class DataDecision(Form):
    state: Literal["in_review", "fulfilled", "refused"]
    decision: Reason


@router.post("/data-requests", tags=["privacy"])
def data_request(data: DataRequest, ctx=Depends(mutation)):
    db, u = ctx
    return {"id": dsr.file(db, u, data.kind, data.body)}


@router.get("/data-requests", tags=["privacy"])
def data_requests(ctx=Depends(reader)):
    """Holders see their own requests; institution administrators see those concerning their credentials."""
    db, u = ctx
    return dsr.mine(db, u) if u["role"] == "citizen" else dsr.queue(db, u)


@router.post("/data-requests/{rid}/decision", tags=["privacy"])
def data_decision(rid: int, data: DataDecision, ctx=Depends(mutation)):
    db, u = ctx
    dsr.decide(db, u, rid, data.state, data.decision)
    return {"ok": True}
