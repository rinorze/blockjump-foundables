"""Create local synthetic accounts and cases. Never runs in the pilot profile."""

from pathlib import Path
import secrets
from datetime import date, timedelta
from core import settings, db, service as svc, models as m
from core.auth import MEMBER
from core.db import one, connect
from getpass import getpass


def setup():
    if db.ENV in settings.HARDENED:
        raise RuntimeError("Seeding is disabled in " + db.ENV + ": use the operator bootstrap procedure")
    db.migrate()
    with connect(True) as c:
        if one(c, "SELECT id FROM users"):
            return
        if db.ENV == "pilot":
            org = c.execute(
                "INSERT INTO orgs(name,role) VALUES('Pilot administration','admin')"
            ).lastrowid
            svc.member(
                c,
                m.Member(
                    handle="operator",
                    password=getpass("Set the private operator password: "),
                    org=org,
                ),
            )
            return
        accounts = []
        for handle, name in [
            ("admin", "Foundables"),
            ("civil", "Prizren · Civil Office"),
            ("pension", "Pension Services"),
            ("health", "Drini Clinic"),
            ("social", "Family Services"),
            ("consular", "Bern Desk"),
            ("verifier", "Independent Review"),
            ("citizen", "Resident accounts"),
        ]:
            org = c.execute(
                "INSERT INTO orgs(name,role) VALUES(?,?)", (name, handle)
            ).lastrowid
            person = (
                svc.person(c, m.Person(name="Lule Hoxha", town="Prizren"))
                if handle == "citizen"
                else None
            )
            secret = secrets.token_urlsafe(15)
            svc.member(
                c, m.Member(handle=handle, password=secret, org=org, person=person)
            )
            accounts.append(f"{handle:<12} {secret:<22} {name}")
        if db.ENV in ("local", "review"):
            Path(".local").mkdir(exist_ok=True)
            p = Path(".local") / (Path(db.PATH).stem + "-accounts.txt")
            with p.open("x", encoding="utf8") as f:
                f.write(
                    "JetaLink | Fictional local accounts only\nUsername     Password               Organisation\n"
                    + "\n".join(accounts)
                    + "\n"
                )
            print("Local account file:", p)
            if db.ENV == "review":
                c.execute(
                    "UPDATE users SET enabled=0 WHERE org IN (SELECT id FROM orgs WHERE role='admin')"
                )


def scenarios():
    if not settings.SEEDING_ALLOWED:
        raise RuntimeError("Local seed disabled")
    with connect(True) as c:
        actors = {u["handle"]: u for u in db.many(c, MEMBER)}

        def case(person, title, urgency):
            return svc.create(
                c,
                actors["civil"],
                m.NewCase(
                    person=person,
                    title=title,
                    priority=urgency,
                    owner=actors["civil"]["org"],
                    assigned=[
                        actors[x]["org"]
                        for x in ("health", "pension", "social", "consular")
                    ],
                ),
            )

        def add(role, action, note, **data):
            rev = one(c, "SELECT revision FROM cases WHERE id=?", cid)["revision"]
            svc.change(
                c,
                actors[role],
                cid,
                m.Change(revision=rev, action=action, body=note, **data),
            )
            return one(c, "SELECT max(id) AS eid FROM entries WHERE cid=?", cid)["eid"]

        def check(role, eid):
            e = svc.entry(c, cid, eid)
            if not svc.verify(c, actors[role], eid, e["record"])["ok"]:
                raise RuntimeError("Seed verification failed")

        expiry = date.today() + timedelta(days=150)
        cid = case(actors["citizen"]["person"], "Proof of life · home visit", "urgent")
        life = add(
            "pension",
            "issue",
            "Mobile team recorded a visit at the listed address.",
            kind="life",
            expires=expiry,
        )
        for role, reason in (
            ("pension", "Visit registered for manual eligibility review."),
            ("social", "Evidence accepted for the assistance file."),
        ):
            check(role, life)
            add(role, "decide", reason, target=life, outcome="retain")
        add(
            "health",
            "issue",
            "Hospital register carries a different reference. Check the original.",
            ref="HX-" + secrets.token_hex(3),
            kind="notice",
            related=life,
        )
        add(
            "civil",
            "share",
            "Independent review of the case requested.",
            org=actors["verifier"]["org"],
        )
        pid = svc.person(c, m.Person(name="Arben Drita", town="Pejë"))
        cid = case(pid, "Residence evidence · address change", "high")
        res = add(
            "civil",
            "issue",
            "Municipal residence extract from the original district.",
            kind="residence",
        )
        check("social", res)
        add(
            "social",
            "decide",
            "Use the recorded district for routing.",
            target=res,
            outcome="refer",
        )
        updated = add(
            "civil",
            "correct",
            "Residence district amended after source review.",
            target=res,
            confirm=True,
        )
        c.executemany("INSERT OR IGNORE INTO examples VALUES(?)", [(res,), (updated,)])
        for name, town, title, priority in [
            ("Vesa Lumi", "Gjakovë", "Consular evidence review", "routine"),
            ("Nora Mali", "Prizren", "In-person renewal", "high"),
            ("Blerim Hasa", "Prishtinë", "Civil extract request", "routine"),
        ]:
            cid = case(svc.person(c, m.Person(name=name, town=town)), title, priority)
            if town == "Gjakovë":
                add(
                    "consular",
                    "issue",
                    "Swiss proof of life and translated copy received. Local recognition pending.",
                    kind="foreign",
                    expires=date.today() + timedelta(days=16),
                )


if __name__ == "__main__":
    setup()
    if db.ENV != "pilot":
        with connect() as c:
            empty = not one(c, "SELECT id FROM cases")
        if empty:
            scenarios()
        else:
            print("Existing records preserved.")
