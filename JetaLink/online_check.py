"""Opt-in, stateful Chrome QA for the operator's dedicated synthetic review site."""

from pathlib import Path
import os, re, secrets, uuid, json

if os.getenv("JL_HOSTED") == "1":
    os.environ.update(
        APP_URL="https://jetalink-foundables.onrender.com",
        ACCOUNTS=".local/cloud-accounts.txt",
    )
else:
    host = Path(".local/review-host.txt").read_text(encoding="ascii").strip()
    assert re.fullmatch("[a-z0-9-]+[.]trycloudflare[.]com", host)
    os.environ.update(APP_URL="https://" + host, ACCOUNTS=".local/reviewers.txt")
from inspect_ui import path_for, login, URL, shot
from playwright.sync_api import sync_playwright, expect


def click(p, s):
    p.get_by_role("button", name=s, exact=True).first.click()


def save(p, s="Checked fictional visit record"):
    if p.locator("dialog [name=body]").count():
        p.locator("dialog [name=body]").fill(s)
    p.locator("dialog .primary").click()
    p.locator("dialog[open]:not(:has([role=alert]))").wait_for(state="hidden")
    if p.locator("dialog [role=alert]").count():
        raise AssertionError(p.locator("dialog [role=alert]").inner_text())


def view(p, route):
    p.goto(URL + path_for(route))
    p.wait_for_selector(".work h1")
    p.reload()
    p.wait_for_selector(".work h1")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")


def work(p):
    return p.request.get(URL + "/api/work").json()


def verify(p):
    click(p, "Check on chain")
    expect(p.locator(".proof h3")).to_have_text("Integrity matched", timeout=60000)


with sync_playwright() as pw:
    b = pw.chromium.launch(channel="chrome")
    errors = []

    def user(role, width=1366):
        p = b.new_page(viewport=dict(width=width, height=810))
        p.add_init_script("if (!localStorage.lang) localStorage.lang='en'")
        p.set_default_timeout(65000)
        p.on("pageerror", lambda e: errors.append(str(e)))
        login(p, role)
        assert work(p)["user"]["role"] == role
        cookie = next(c for c in p.context.cookies() if c["name"] == "jl_session")
        assert (
            cookie["secure"] and cookie["httpOnly"] and cookie["sameSite"] == "Strict"
        )
        return p

    public = b.new_page()
    public.add_init_script("if (!localStorage.lang) localStorage.lang='en'")
    public.set_default_timeout(60000)
    r = public.goto(URL)
    assert (
        r.ok
        and r.url.startswith("https://")
        and r.headers.get("strict-transport-security")
    )
    assert public.request.get(URL + "/api/work").status == 401
    assert public.request.get(URL + "/docs").status == 404
    assert public.request.get(URL + "/openapi.json").status == 404
    assert public.request.get(URL + "/api/health").json()["environment"] == "review"
    public.locator("footer a[href='/developers']").click()
    public.locator(".devPanel").wait_for()
    public.locator("header a[href='/verify']").click()
    click(public, "Load example v1")
    click(public, "Check integrity")
    expect(public.locator(".proof h3")).to_have_text("Integrity matched", timeout=50000)
    expect(public.locator(".proof")).to_contain_text("Superseded")
    print("Public HTTPS, privacy headers, unauthorized access, historical demo passed")
    resident = user("citizen", 390)
    assert len(work(resident)["cases"]) == 1 and not work(resident)["users"]
    payload = {"name": "No office", "role": "admin"}
    headers = {"X-JetaLink": "1", "Origin": URL, "Idempotency-Key": str(uuid.uuid4())}
    assert (
        resident.request.post(URL + "/api/orgs", headers=headers, data=payload).status
        == 403
    )
    assert (
        resident.request.post(
            URL + "/api/people",
            headers=headers,
            data={"name": "Not created", "town": "Test"},
        ).status
        == 403
    )
    view(resident, "dashboard")
    shot(resident, "online-portal")
    civil = user("civil")
    view(civil, "people")
    label = "Fictional " + secrets.token_hex(3)
    click(civil, "New resident")
    civil.locator("dialog [name=name]").fill(label)
    civil.locator("dialog [name=town]").fill("Prizren")
    save(civil)
    civil.locator(".tools input").fill(label)
    civil.locator(".item").filter(has_text=label).locator("button").click()
    civil.locator("dialog [name=title]").fill("Residence review · synthetic")
    for box in civil.locator("dialog [name=assigned]").all():
        box.check()
    save(civil)
    civil.wait_for_selector(".caseGrid")
    route = "case/" + civil.url.rsplit("/", 1)[-1]
    cid = int(route.split("/")[1])
    click(civil, "Issue certificate")
    civil.locator("dialog [name=kind]").select_option("residence")
    save(civil, "Residence district A")
    click(civil, "Invite verifier")
    civil.locator("dialog [name=org]").select_option(index=1)
    save(civil)
    original = next(x for x in work(civil)["entries"] if x["cid"] == cid)
    old = "entry/" + str(original["id"])
    verifier = user("verifier", 820)
    view(verifier, old)
    verify(verifier)
    print("New online case", cid, "registered and independently checked")
    offices = [user("pension", 390), user("social")]
    for p in offices:
        view(p, old)
        verify(p)
        click(p, "Record decision")
        p.locator("dialog [name=outcome]").select_option("retain")
        save(p)
    view(civil, old)
    click(civil, "Correct")
    civil.locator("dialog [name=confirm]").check()
    save(civil, "Corrected to district B after rechecking the extract")
    expect(civil.locator(".task")).to_have_count(2, timeout=40000)
    rows = [r for r in work(civil)["reviews"] if r["cid"] == cid]
    rid = str(rows[0]["replacement"])
    view(civil, "impact/" + rid)
    expect(civil.locator(".destinations button")).to_have_count(2)
    shot(civil, "online-review")
    view(verifier, "entry/" + rid)
    verify(verifier)
    for i, p in enumerate(offices):
        view(p, "entry/" + rid)
        verify(p)
        click(p, "Acknowledge")
        save(p)
        click(p, "Reassess decision")
        p.locator("dialog [name=outcome]").select_option("amend" if i else "retain")
        save(p)
    view(verifier, old)
    verify(verifier)
    expect(verifier.locator(".proof")).to_contain_text("Superseded")
    click(verifier, "Alter a copy")
    click(verifier, "Check on chain")
    expect(verifier.locator(".proof h3")).to_have_text(
        "Integrity mismatch", timeout=60000
    )
    view(civil, route)
    click(civil, "Resolve case")
    save(civil)
    view(civil, "impact/" + rid)
    assert all(
        r["outcome"] and r["acknowledgement"]
        for r in work(civil)["reviews"]
        if r["cid"] == cid
    )
    assert len(work(resident)["cases"]) == 1
    click(civil, "Sign out")
    civil.wait_for_selector("input[name=handle]")
    assert civil.request.get(URL + "/api/work").status == 401
    assert not errors, errors
    print(
        "Online correction, office acknowledgements, reassessments, history, tamper, resolution and logout passed"
    )
    b.close()
