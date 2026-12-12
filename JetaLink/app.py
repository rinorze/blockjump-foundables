"""JetaLink Reconcile. Run from this directory with one Uvicorn worker."""

import json
import sqlite3
from uuid import UUID
from fastapi import FastAPI, Request, Response, Header, Depends
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from core import auth, models as m, service as svc, db as store
from core.db import one, many, need, connect
import registry_client as reg

store.migrate()
app = FastAPI(
    title="JetaLink Reconcile",
    version="2.0",
    docs_url=None if store.ENV == "pilot" else "/docs",
)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"]
)


@app.middleware("http")
async def policy(request: Request, call_next):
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
    return result


@app.exception_handler(RequestValidationError)
def invalid(request, exc):
    # FastAPI's default validation response includes the submitted input.
    return JSONResponse({"detail": "invalid"}, 422)


@app.exception_handler(sqlite3.IntegrityError)
def duplicate(request, exc):
    return JSONResponse({"detail": "duplicate"}, 409)


def mutation(request: Request, idempotency_key: UUID = Header()):
    with connect(True) as db:
        u = auth.current(db, request)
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
        u = auth.login(db, request, response, data.handle, data.password)
        svc.log(db, u, None, "signin")
        return u


@app.post("/api/logout")
def logout(request: Request, response: Response):
    with connect(True) as db:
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
        people = (
            many(db, "SELECT * FROM people ORDER BY name")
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
        return dict(
            user=u,
            mode=store.MODE,
            environment=store.ENV,
            cases=cases,
            entries=entries,
            people=people,
            orgs=orgs,
            users=many(db, auth.MEMBER + " ORDER BY u.handle") if admin else [],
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
                "SELECT * FROM alerts WHERE user=? ORDER BY id DESC LIMIT 100",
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
    need(u["role"] == "admin" and u["id"] != data.user)
    need(
        db.execute(
            "UPDATE users SET enabled=? WHERE id=?", (data.enabled, data.user)
        ).rowcount,
        "missing",
        404,
    )
    db.execute("DELETE FROM sessions WHERE user=?", (data.user,))
    svc.log(db, u, None, "enable" if data.enabled else "disable", str(data.user))
    return {"ok": True}


@app.post("/api/cases")
def create(data: m.NewCase, ctx=Depends(mutation)):
    return {"id": svc.create(*ctx, data)}


@app.post("/api/cases/{cid}")
def change(cid: int, data: m.Change, ctx=Depends(mutation)):
    svc.change(*ctx, cid, data)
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
    need(reg.ADDRESS.fullmatch(data.tar), "invalid", 422)
    return svc.registry(
        reg.verify_payload,
        data.tar,
        data.version,
        {"format": "JetaLink/1", "commitment": data.commitment},
    )


@app.get("/api/example")
def example():
    # Explicitly opted-in, blinded synthetic pair only. Never expose pilot activity.
    if store.ENV != "local" or store.MODE != "live":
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


app.mount("/", StaticFiles(directory="dist", html=True, check_dir=False), name="web")
