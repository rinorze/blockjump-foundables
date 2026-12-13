import secrets
from test_flow import env, client, work, post, create, change
from core import db


def test_intake_directory(env):
    civil = client(env, "civil")
    pension = client(env, "pension")
    pid = post(civil, "people", dict(name="Private Test", town="Fiction"))["id"]
    assert any(p["id"] == pid for p in work(civil)["people"])
    assert not any(p["id"] == pid for p in work(pension)["people"])
    post(
        pension,
        "cases",
        dict(
            person=pid, title="No access", owner=env["pension"][0], priority="routine"
        ),
        404,
    )
    create(env, civil, pid)
    assert any(p["id"] == pid for p in work(pension)["people"])


def test_scoped_invitation(env):
    admin = client(env, "admin")
    social = client(env, "social")
    org = env["social"][0]
    post(social, "invite", dict(org=org), 403)
    token = post(admin, "invite", dict(org=org, manager=True))["token"]
    info = dict(handle="lead", password=secrets.token_urlsafe(), token=token)
    post(social, "accept", info)
    post(social, "accept", info, 403)
    team = client({"lead": (org, info["password"])}, "lead")
    assert len(work(team)["users"]) == 2 and not work(team)["security"]
    post(team, "invite", dict(org=org, manager=True), 403)
    post(team, "invite", dict(org=env["civil"][0]), 403)
    post(team, "access", dict(user=work(admin)["user"]["id"], enabled=False), 403)
    post(team, "access", dict(user=work(social)["user"]["id"], enabled=False))
    assert social.get("/api/work").status_code == 401
    expired = post(team, "invite", dict(org=org))["token"]
    with db.connect(True) as conn:
        conn.execute("UPDATE invitations SET expires=0")
    post(team, "accept", info | dict(token=expired), 403)


def test_mail_and_owner(env):
    civil = client(env, "civil")
    social = client(env, "social")
    cid = create(env, civil)
    u = work(civil)["user"]
    change(civil, cid, "officer", 422, target=work(social)["user"]["id"])
    change(civil, cid, "officer", target=u["id"])
    assert work(civil)["owners"][0]["id"] == u["id"]
    assert not work(social)["owners"]
    aid = work(civil)["alerts"][0]["id"]
    post(social, f"seen/{aid}", {}, 404)
    post(civil, f"seen/{aid}", {})
    assert sum(a["seen"] for a in work(civil)["alerts"]) == 1
