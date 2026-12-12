"""One synthetic case per rehearsal. Runs are isolated by Registry mode."""
import calendar
import json
import logging
import os
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

import httpx
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
import registry_client as reg

app = FastAPI(title="JetaLink | Foundables", version="1.0")
mode = os.getenv("REGISTRY_MODE","demo")
if mode not in ("live","demo"):
    raise RuntimeError("Set REGISTRY_MODE to live or demo")
db_path = os.getenv("DB_PATH","foundables.sqlite")
code = os.getenv("PREVIEW_CODE","")
roles = {"issue":"pension","renew":"pension","revoke":"pension","notify":"health",
         "correct":"civil","confirm":"civil","maintain":"pension","review":"pension",
         "support":"social","dismiss":"social","amend":"health","accept":"health",
         "attest":"consular","reset":"admin"}
tickets = {role:secrets.token_urlsafe(32) for role in set(roles.values())}
log = logging.getLogger("uvicorn.error")


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def require(condition, message, status=409):
    if not condition:
        raise HTTPException(status,message)


@contextmanager
def transaction():
    db = sqlite3.connect(db_path,timeout=40)
    db.row_factory = sqlite3.Row
    try:
        with db:
            db.execute("BEGIN IMMEDIATE")
            yield db
    finally:
        db.close()


with transaction() as conn:
    conn.executescript(Path("migrations/001.sql").read_text())
    if not conn.execute("SELECT 1 FROM runs WHERE mode=?",(mode,)).fetchone():
        conn.execute("INSERT INTO runs(mode,created) VALUES(?,?)",(mode,now()))


@app.middleware("http")
async def protect(request:Request,call_next):
    if request.url.path.startswith("/api/"):
        if code and not secrets.compare_digest(request.headers.get("x-preview","").encode(),code.encode()):
            return JSONResponse({"detail":"Access code required"},401)
        if request.method=="POST" and request.headers.get("content-type","").split(";")[0]!="application/json":
            return JSONResponse({"detail":"JSON required"},415)
    result=await call_next(request)
    result.headers["Cache-Control"]="no-store"
    result.headers["X-Content-Type-Options"]="nosniff"
    result.headers["X-Frame-Options"]="DENY"
    return result


def external(fn,*args):
    try:
        return fn(*args)
    except (httpx.HTTPError,reg.RegistryError,ValueError,KeyError,TypeError) as exc:
        log.warning("Registry check failed (%s)",type(exc).__name__)
        raise HTTPException(503,"Registry or contract unavailable. Check diagnostics before retrying.") from exc


class Session(BaseModel):
    role: Literal["admin","health","pension","civil","social","consular"]


@app.post("/api/rehearsal")
def rehearsal(data:Session):
    """Explicit simulation only. All roles available to the presenter."""
    return {"ticket":tickets[data.role]}


def active(db):
    return db.execute("SELECT max(id) FROM runs WHERE mode=?",(mode,)).fetchone()[0]


def rows(db,run):
    return [dict(row)|{"record":json.loads(row["record"])} for row in
            db.execute("SELECT * FROM events WHERE run=? ORDER BY id",(run,))]


def life_status(life):
    if not life:
        return "missing"
    if life["action"]=="revoke":
        return "revoked"
    return "expired" if life["record"]["until"]<=now() else "valid"


def project(events):
    index={e["action"]:e for e in events}
    life=next((e for e in reversed(events) if e["action"] in ("issue","renew","revoke")),None)
    status=life_status(life)
    decision=index.get("correct") or index.get("confirm")
    notice=index.get("notify")
    todo=[]
    if not life:
        todo=["issue"]
    elif not notice:
        todo=["notify","renew","attest"]
        if status!="revoked":
            todo.append("revoke")
        if "attest" in index:
            todo.remove("attest")
    elif not decision:
        todo=["correct"]
        if not notice["record"]["mismatch"]:
            todo.append("confirm")
    else:
        actions=["maintain","dismiss","amend"] if "correct" in index else ["review","support","accept"]
        todo=[a for a in actions if a not in index]
    return dict(life=life,status=status,decision=decision,notice=notice,todo=todo)


def state(db):
    run=active(db)
    events=rows(db,run)
    checks=[dict(row) for row in db.execute(
        "SELECT event,checked,ok FROM checks JOIN events ON checks.event=events.id WHERE run=? ORDER BY checks.id DESC LIMIT 10",(run,))]
    return dict(mode=mode,run=run,events=events,roles=roles,checks=checks,**project(events))


@app.get("/api/state")
def get_state():
    with transaction() as db:
        return state(db)


class Action(BaseModel):
    model_config=ConfigDict(extra="forbid")
    run:int=Field(gt=0)
    revision:int=Field(ge=0)
    action:str=Field(max_length=12)
    reference:Literal["KS-041","KS-014"]="KS-014"
    channel:Literal["office","mobile"]="mobile"
    reviewed:bool=False
    translation:bool=False


@app.post("/api/action")
def act(data:Action,authorization:str=Header(default="")):
    action=data.action
    require(action in roles,"Unknown action",422)
    role=roles[action]
    require(secrets.compare_digest(authorization.encode(),("Bearer "+tickets[role]).encode()),"Wrong role",403)
    with transaction() as db:
        s=state(db)
        require((data.run,data.revision)==(s["run"],len(s["events"])),"Stale case. Refresh first.")
        if action=="reset":
            db.execute("INSERT INTO runs(mode,created) VALUES(?,?)",(mode,now()))
            return state(db)
        require(action in s["todo"],"Decision blocked or already recorded")
        if role=="civil":
            require(data.reviewed,"Review both sources first",422)
        if action=="attest":
            require(data.translation,"Translation evidence required",422)

        prior=None
        links=[]
        details={}
        if action in ("renew","revoke"):
            prior=s["life"]
        if role=="civil":
            prior=s["notice"]
        if prior:
            links.append(prior)
        if action in ("notify","attest") or role=="civil":
            links.append(s["life"])
        if s["decision"]:
            links.append(s["decision"])

        stamp=now()
        if action in ("issue","renew"):
            t=datetime.fromisoformat(stamp)
            year=t.year+(t.month+5)//12
            month=(t.month+5)%12+1
            until=t.replace(year=year,month=month,day=min(t.day,calendar.monthrange(year,month)[1]))
            details=dict(channel=data.channel,until=until.isoformat(),scheme="basic")
        if action=="notify":
            details=dict(reference=data.reference,mismatch=data.reference!="KS-041",lifeAtNotice=s["status"])
        if role=="civil":
            details=dict(reviewed=True,basis="source correction" if action=="correct" else "civil register extract")
        if action=="attest":
            details=dict(translation=True,jurisdiction="CH",issuer="Alpine Desk (fictional)",recognition="pending")

        record=dict(action=action,role=role,run=data.run,subject="KS-041",time=stamp,
                    version=prior["version"]+1 if prior else 1,salt=secrets.token_hex(32),
                    links=[{k:e[k] for k in ("tar","version","checksum")} for e in links],**details)
        result=external(reg.anchor,mode=="live",record,prior["tar"] if prior else None)
        db.execute("INSERT INTO events(run,action,tar,version,checksum,record) VALUES(?,?,?,?,?,?)",
                   (data.run,action,result["id"],record["version"],result["checksum"].lower(),json.dumps(record)))
        log.info("Saved run %d revision %d in %s mode",data.run,data.revision+1,mode)
        return state(db)


class Presentation(BaseModel):
    event:int=Field(gt=0)
    record:dict


@app.post("/api/verify")
def verify(data:Presentation):
    with transaction() as db:
        row=db.execute("SELECT events.* FROM events JOIN runs ON runs.id=events.run WHERE events.id=? AND mode=?",
                       (data.event,mode)).fetchone()
        require(row,"Unknown evidence",404)
        tar,v=row["tar"],row["version"]
        try:
            computed=reg.digest(reg.payload(data.record))
        except (ValueError,RecursionError) as exc:
            raise HTTPException(422,"Invalid canonical data") from exc
        if mode=="live":
            proof=external(reg.verify,tar,v,data.record)
        else:
            latest=db.execute("SELECT max(version) FROM events WHERE tar=?",(tar,)).fetchone()[0]
            proof=dict(ok=computed==row["checksum"],computed=computed,registry=row["checksum"],
                       contract=None,latest=latest,tar=tar,version=v)
        proof["ok"]=proof["ok"] and computed==row["checksum"]
        db.execute("INSERT INTO checks(event,checked,ok) VALUES(?,?,?)",(data.event,now(),proof["ok"]))
        return dict(mode=mode,**proof)


@app.get("/api/diagnostics")
def diagnostics():
    return {"mode":mode,**(external(reg.status) if mode=="live" else {})}


app.mount("/",StaticFiles(directory="dist",html=True,check_dir=False),name="web")
