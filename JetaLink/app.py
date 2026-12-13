"""JetaLink Reconcile. Run from this directory with one Uvicorn worker."""

import json
import os
import time
import secrets
import re
from fastapi import HTTPException
import sqlite3
from uuid import UUID
from fastapi import FastAPI, Request, Response, Header, Depends
from pathlib import Path
from fastapi.responses import JSONResponse, FileResponse
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import http_exception_handler
from starlette.exceptions import HTTPException as StarletteHTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from core import auth, models as m, service as svc, db as store, settings
from core.db import one, many, need, connect
import registry_client as reg

settings.require()
store.migrate()
review = store.ENV == "review"
hardened = store.ENV in settings.HARDENED
origin = os.getenv("JL_PUBLIC_HOST", "")
if review and not re.fullmatch(r"[a-z0-9-]+\.(?:trycloudflare|onrender)\.com", origin):
    raise RuntimeError("Review requires the exact HTTPS hostname")
app = FastAPI(
    openapi_url=None if review or hardened or store.ENV == "pilot" else "/openapi.json",
    title="JetaLink Reconcile",
    version="3.0",
    docs_url=None if hardened or store.ENV == "pilot" else "/docs",
)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=[origin] if review else ["localhost", "127.0.0.1", "testserver"],
)


@app.middleware("http")
async def policy(request: Request, call_next):
    if review:
        if request.headers.get("x-forwarded-proto") != "https" or (
            request.method == "POST"
            and request.headers.get("origin") != "https://" + origin
        ):
            return JSONResponse({"detail": "forbidden"}, 403)
        if request.url.path.startswith("/api/"):
            try:
                auth.limit("total", "all", 480)
                if request.method == "POST":
                    auth.limit("writes", "all", 100)
            except HTTPException:
                return JSONResponse({"detail": "slow"}, 429)
    if request.method == "POST":
        if (
            request.headers.get("x-jetalink") != "1"
            or request.headers.get("content-type", "").split(";")[0]
            != "application/json"
        ):
            return JSONResponse({"detail": "invalid"}, 415)
        size = request.headers.get("content-length", "")
        if not size.isdecimal() or len(size) > 6 or int(size) > 64000:
            return JSONResponse({"detail": "invalid"}, 413)
    result = await call_next(request)
    result.headers.update(
        {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
            "Referrer-Policy": "no-referrer",
        }
    )
    if review:
        result.headers["Strict-Transport-Security"] = "max-age=3600"
        result.headers["X-Robots-Tag"] = "noindex, nofollow"
    return result


@app.exception_handler(RequestValidationError)
def invalid(request, exc):
    # FastAPI's default validation response includes the submitted input.
    return JSONResponse({"detail": "invalid"}, 422)


@app.exception_handler(StarletteHTTPException)
async def not_found(request, exc):
    # A mistyped page address gets the app shell, which shows a translated
    # "page not found" view. The status stays 404. API and asset paths keep JSON.
    path = request.url.path
    if (
        exc.status_code == 404
        and request.method in ("GET", "HEAD")
        and not path.startswith("/api/")
        and "." not in path.rsplit("/", 1)[-1]
        and "text/html" in request.headers.get("accept", "")
        and Path("dist/index.html").is_file()
    ):
        return FileResponse("dist/index.html", status_code=404)
    return await http_exception_handler(request, exc)


@app.exception_handler(sqlite3.IntegrityError)
def duplicate(request, exc):
    return JSONResponse({"detail": "duplicate"}, 409)


def mutation(request: Request, idempotency_key: UUID = Header()):
    with connect(True) as db:
        u = auth.current(db, request)
        if review:
            need(u["role"] != "admin")
            auth.limit("actor", u["id"], 30)
            need(one(db, "SELECT count(*) n FROM requests")["n"] < 2000, "slow", 429)
        db.execute("INSERT INTO requests VALUES(?,?)", (u["id"], str(idempotency_key)))
        yield db, u


@app.get("/api/health")
def health():
    with connect() as db:
        return {
            "mode": store.MODE,
            "environment": store.ENV,
            "ok": bool(one(db, "SELECT 1")),
        }


@app.get("/api/registry")
def registry(request: Request):
    auth.limit("status", request.client.host, 60)
    return {
        "mode": store.MODE,
        **(svc.registry(reg.status) if store.MODE == "live" else {}),
    }


@app.post("/api/login")
def login(request: Request, response: Response, data: m.Credentials):
    with connect(True) as db:
        try:
            u = auth.login(db, request, response, data.handle, data.password, data.code)
            need(not review or u["role"] != "admin", "credentials", 401)
        except HTTPException as error:
            if error.status_code == 401:
                db.rollback()
                auth.record_failure(db, request, data.handle)
                db.execute(
                    "INSERT INTO security_log(stamp,event) VALUES(?,'denied')",
                    (store.now(),),
                )
                db.commit()
            raise
        svc.log(db, u, None, "signin")
        return u


@app.post("/api/logout")
def logout(request: Request, response: Response):
    with connect(True) as db:
        try:
            svc.log(db, auth.current(db, request), None, "logout")
        except HTTPException:
            pass
        auth.logout(db, request, response)
        return {"ok": True}


@app.get("/api/work")
def work(request: Request):
    with connect() as db:
        u = auth.current(db, request)
        where, params = svc.visible(u)
        cases = many(
            db,
            svc.CASE + " WHERE " + where + " ORDER BY c.updated DESC,c.id DESC",
            *params,
        )
        ids = "SELECT c.id FROM cases c WHERE " + where
        entries = many(
            db, svc.ENTRY + " WHERE e.cid IN (" + ids + ") ORDER BY e.id DESC", *params
        )
        for e in entries:
            e["record"] = json.loads(e["record"])
            e["commitment"] = reg.digest(e["record"])
        admin = u["role"] == "admin"
        scope, values = svc.directory(u)
        people = (
            many(
                db,
                "SELECT p.* FROM people p WHERE " + scope + " ORDER BY p.name",
                *values,
            )
            if u["role"] in svc.CREATE
            else []
        )
        orgs = (
            many(db, "SELECT * FROM orgs ORDER BY name")
            if u["role"] != "citizen"
            else many(
                db,
                """SELECT DISTINCT o.* FROM orgs o JOIN assignments a ON a.org=o.id
          JOIN cases c ON c.id=a.cid WHERE c.person=?""",
                u["person"],
            )
        )
        owners = many(
            db,
            """SELECT o.cid,u.id,u.handle,u.enabled FROM owners o JOIN users u ON u.id=o.uid
                  WHERE o.cid IN ("""
            + ids
            + ") AND (? OR u.org=?)",
            *params,
            admin,
            u["org"],
        )
        return dict(
            agents=many(
                db,
                "SELECT id,handle,org FROM users WHERE enabled=1 AND (? OR org=?)",
                admin,
                u["org"],
            )
            if u["role"] in svc.CREATE
            else [],
            owners=owners,
            security=many(
                db,
                """SELECT stamp,action,actor,body FROM activity WHERE cid IS NULL
                UNION ALL SELECT stamp,event,uid,'' FROM security_log ORDER BY stamp DESC LIMIT 300""",
            )
            if admin
            else [],
            user=u,
            mode=store.MODE,
            environment=store.ENV,
            cases=cases,
            entries=entries,
            people=people,
            orgs=orgs,
            users=many(db, auth.MEMBER + " ORDER BY u.handle")
            if admin
            else many(db, auth.MEMBER + " WHERE u.org=? ORDER BY u.handle", u["org"])
            if u["manager"]
            else [],
            assignments=many(
                db, "SELECT * FROM assignments WHERE cid IN (" + ids + ")", *params
            ),
            issues=many(
                db,
                "SELECT * FROM issues WHERE cid IN (" + ids + ") ORDER BY id DESC",
                *params,
            ),
            reviews=many(
                db,
                """SELECT r.*,
                (SELECT max(a.seen) FROM deliveries d JOIN alerts a ON a.id=d.alert
                 WHERE d.review=r.id) AS delivered
                FROM reviews r WHERE r.cid IN ("""
                + ids
                + ") ORDER BY r.id DESC",
                *params,
            ),
            alerts=many(
                db,
                """SELECT a.*,d.review FROM alerts a LEFT JOIN deliveries d ON d.alert=a.id
                WHERE a.user=? ORDER BY a.id DESC""",
                u["id"],
            ),
            checks=many(
                db,
                """SELECT v.*,a.org,o.role,o.name FROM validations v JOIN users a ON a.id=v.actor JOIN orgs o ON o.id=a.org
                        JOIN entries e ON e.id=v.entry WHERE e.cid IN ("""
                + ids
                + ") ORDER BY v.id DESC",
                *params,
            ),
            activity=many(
                db,
                """SELECT a.*,o.name,doc.sha256 FROM activity a JOIN orgs o ON a.org=o.id
                          LEFT JOIN documents doc ON doc.activity=a.id
                          WHERE (a.internal=0 OR a.org=?) AND a.cid IN ("""
                + ids
                + ") ORDER BY a.id DESC",
                u["org"],
                *params,
            ),
        )


@app.post("/api/people")
def person(data: m.Person, ctx=Depends(mutation)):
    db, u = ctx
    need(u["role"] in svc.CREATE)
    pid = svc.person(db, data)
    svc.log(db, u, None, "person", str(pid))
    return {"id": pid}


@app.post("/api/orgs")
def org(data: m.Organisation, ctx=Depends(mutation)):
    db, u = ctx
    need(u["role"] == "admin")
    row = db.execute(
        "INSERT INTO orgs(name,role) VALUES(?,?)", (data.name, data.role)
    ).lastrowid
    svc.log(db, u, None, "org", str(row))
    return {"id": row}


@app.post("/api/users")
def user(data: m.Member, ctx=Depends(mutation)):
    db, u = ctx
    need(u["role"] == "admin")
    uid = svc.member(db, data)
    svc.log(db, u, None, "member", str(uid))
    return {"id": uid}


@app.post("/api/access")
def access(data: m.Access, ctx=Depends(mutation)):
    db, u = ctx
    need(u["id"] != data.user)
    need(
        u["role"] == "admin"
        or (
            u["manager"]
            and one(
                db,
                auth.MEMBER
                + " WHERE u.id=? AND u.org=? AND NOT EXISTS(SELECT 1 FROM managers WHERE uid=u.id)",
                data.user,
                u["org"],
            )
        )
    )
    if not data.enabled:
        db.execute("DELETE FROM invitations WHERE inviter=?", (data.user,))
    need(
        db.execute(
            "UPDATE users SET enabled=? WHERE id=?", (data.enabled, data.user)
        ).rowcount,
        "missing",
        404,
    )
    db.execute("DELETE FROM sessions WHERE user=?", (data.user,))
    if data.enabled:
        svc.backfill(db, data.user)
    svc.log(db, u, None, "enable" if data.enabled else "disable", str(data.user))
    return {"ok": True}


@app.post("/api/invite")
def invite(data: m.Invite, ctx=Depends(mutation)):
    db, u = ctx
    need(
        u["role"] == "admin"
        or (u["manager"] and u["org"] == data.org and not data.manager)
    )
    need(
        one(
            db,
            "SELECT id FROM orgs WHERE id=? AND role NOT IN ('admin','citizen')",
            data.org,
        ),
        "institution",
        422,
    )
    token = secrets.token_urlsafe(34)
    db.execute("DELETE FROM invitations WHERE expires<=?", (time.time(),))
    db.execute(
        "INSERT INTO invitations VALUES(?,?,?,?,?)",
        (
            auth.token_hash(token),
            data.org,
            u["id"],
            int(time.time()) + 1800,
            data.manager,
        ),
    )
    svc.log(db, u, None, "invite", str(data.org))
    return {"token": token}


@app.post("/api/accept")
def accept(data: m.Accept, request: Request):
    auth.limit("join", request.client.host, 12)
    with connect(True) as db:
        invitation = one(
            db,
            "DELETE FROM invitations WHERE hash=? AND expires>? RETURNING *",
            auth.token_hash(data.token),
            time.time(),
        )
        need(invitation, "expiredInvite", 403)
        uid = svc.member(
            db,
            m.Member(org=invitation["org"], handle=data.handle, password=data.password),
        )
        if invitation["manager"]:
            db.execute("INSERT INTO managers VALUES(?)", (uid,))
        svc.log(db, one(db, auth.MEMBER + " WHERE u.id=?", uid), None, "accept")
        return {"ok": True}


@app.post("/api/cases")
def create(data: m.NewCase, ctx=Depends(mutation)):
    return {"id": svc.create(*ctx, data)}


@app.post("/api/cases/{cid}")
def change(cid: int, data: m.Change, ctx=Depends(mutation)):
    svc.change(*ctx, cid, data)
    return {"ok": True}


@app.post("/api/seen/{aid}")
def read_alert(aid: int, ctx=Depends(mutation)):
    db, u = ctx
    need(
        db.execute(
            "UPDATE alerts SET seen=1 WHERE user=? AND id=?", (u["id"], aid)
        ).rowcount,
        "missing",
        404,
    )
    return {"ok": True}


@app.post("/api/seen")
def seen(ctx=Depends(mutation)):
    db, u = ctx
    db.execute("UPDATE alerts SET seen=1 WHERE user=?", (u["id"],))
    return {"ok": True}


@app.post("/api/verify")
def verify(data: m.Check, ctx=Depends(mutation)):
    return svc.verify(*ctx, data.entry, data.record)


@app.post("/api/public")
def public(data: m.PublicCheck, request: Request):
    """No database lookup and no subject attributes. Verify a blinded receipt."""
    auth.limit("public", request.client.host, 24)
    need(store.MODE == "live", "simulation", 409)
    need(reg.valid_tar(data.tar), "invalid", 422)
    proof = svc.registry(
        reg.verify_payload,
        data.tar,
        data.version,
        {"format": "JetaLink/1", "commitment": data.commitment},
    )
    proof.pop("receipt", None)
    return {**proof, "checkedAt": store.now()}


@app.get("/api/example")
def example():
    # Explicitly opted-in, blinded synthetic pair only. Never expose pilot activity.
    if store.ENV not in ("local", "review") or store.MODE != "live":
        return []
    with connect() as db:
        return [
            dict(
                tar=e["tar"],
                version=e["version"],
                commitment=reg.digest(json.loads(e["record"])),
            )
            for e in many(
                db,
                "SELECT * FROM entries WHERE id IN (SELECT entry FROM examples) ORDER BY version",
            )
        ]


def web_page():
    return FileResponse("dist/index.html")


# Use the same path list as React Router. Missing assets and API paths stay 404s.
web_routes = Path(__file__).parent / "src" / "routes.json"
for path in json.loads(web_routes.read_text(encoding="utf-8")).values():
    route = (
        path.replace(":id", "{id:int}")
        .replace(":receipt", "{receipt}")
        .replace(":pid", "{pid}")
    )
    app.add_api_route(route, web_page, methods=["GET", "HEAD"], include_in_schema=False)


from api_v1 import router as api_v1  # noqa: E402

app.include_router(api_v1)


@app.on_event("startup")
def start_workers():
    from core import anchoring

    # Live Registry writes are performed by one background worker per process.
    # Tests and simulation never start it.
    if store.MODE == "live" and store.ENV != "test":
        anchoring.start()
app.mount("/", StaticFiles(directory="dist", html=True, check_dir=False), name="web")
