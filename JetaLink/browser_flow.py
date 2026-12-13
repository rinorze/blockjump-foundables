"""Exercise real browser controls against a separate fresh local database."""

import os, secrets, time, threading, json
from pathlib import Path
import uvicorn

Path(".local").mkdir(exist_ok=True)
key = "qa-" + secrets.token_hex(4)
os.environ.update(
    APP_ENV="local",
    DB_PATH=".local/" + key + ".sqlite",
    ACCOUNTS=".local/" + key + "-accounts.txt",
    APP_URL="http://127.0.0.1:8137",
)
import seed
from app import app
from inspect_ui import path_for, login, shot, URL
from playwright.sync_api import sync_playwright, expect

seed.setup()
server = uvicorn.Server(
    uvicorn.Config(app, host="127.0.0.1", port=8137, log_level="error")
)
threading.Thread(target=server.run, daemon=True).start()
for i in range(60):
    if server.started:
        break
    time.sleep(0.15)
assert server.started
live = os.environ.get("REGISTRY_MODE") == "live"


def button(page, name):
    page.get_by_role("button", name=name, exact=True).first.click()


def field(page, k):
    return page.locator('dialog [name="' + k + '"]')


def save(p, note="Officer reviewed the fictional original"):
    if field(p, "body").count():
        field(p, "body").fill(note)
    p.locator("dialog .primary").click()
    p.locator("dialog[open]:not(:has([role=alert]))").wait_for(
        state="hidden", timeout=60000
    )
    if p.locator("dialog [role=alert]").count():
        raise AssertionError(p.locator("dialog [role=alert]").inner_text())


def view(p, route):
    p.goto(URL + path_for(route))
    p.reload()
    p.wait_for_selector(".work h1")


def check(p):
    button(p, "Check on chain" if live else "Compare locally")
    expect(p.locator(".proof h3")).to_have_text("Integrity matched", timeout=30000)


def issue(p, kind):
    button(p, "Issue certificate")
    field(p, "kind").select_option(kind)
    if kind == "life":
        field(p, "expires").fill("2030-10-10")
    if kind == "notice":
        field(p, "ref").fill("MISMATCH")
    save(p)


with sync_playwright() as pw:
    b = pw.chromium.launch(channel="chrome")
    errors = []

    def user(role, width=1360):
        p = b.new_page(viewport=dict(width=width, height=920))
        p.add_init_script("if (!localStorage.lang) localStorage.lang='en'")
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.set_default_timeout(45000)
        login(p, role)
        return p

    civil = user("civil")
    view(civil, "people")
    button(civil, "New resident")
    field(civil, "name").fill("Test Resident")
    field(civil, "town").fill("Gjakovë")
    save(civil)
    civil.locator(".item").filter(has_text="Test Resident").locator("button").click()
    field(civil, "title").fill("Residence and pension evidence")
    for box in field(civil, "assigned").all():
        box.check()
    shot(civil, "new-case")
    save(civil)
    civil.wait_for_selector(".caseGrid")
    route = "case/" + civil.url.rsplit("/", 1)[-1]
    button(civil, "Assign officer")
    field(civil, "target").select_option(index=1)
    save(civil, "Owner will check the file")
    expect(civil.locator(".pageTitle")).to_contain_text("Assigned to")
    issue(civil, "civil")
    civil.locator(".caseGrid a.item").first.click()
    check(civil)
    button(civil, "Record decision")
    field(civil, "outcome").select_option("retain")
    save(civil)
    issue(civil, "residence")
    button(civil, "Invite verifier")
    field(civil, "org").select_option(index=1)
    save(civil)
    verifier = user("verifier", 820)
    view(verifier, route)
    verifier.locator(".caseGrid a.item").first.click()
    check(verifier)
    button(verifier, "Alter a copy")
    assert not verifier.locator(".proof").count()
    button(verifier, "Check on chain" if live else "Compare locally")
    expect(verifier.locator(".proof h3")).to_have_text("Integrity mismatch")
    shot(verifier, "mismatch")
    assert not verifier.get_by_role("button", name="Correct", exact=True).count()
    pension = user("pension", 390)
    social = user("social")
    for actor in [pension, social]:
        view(actor, route)
        actor.locator(".caseGrid a.item").filter(
            has_text="Residence certificate"
        ).last.click()
        check(actor)
        button(actor, "Record decision")
        field(actor, "outcome").select_option("retain")
        save(actor)
    print("Accounts, case creation, issue, verification, two decisions passed")
    admin = user("admin")
    view(admin, "team")
    button(admin, "New account")
    pw_local = secrets.token_urlsafe(16)
    field(admin, "handle").fill("resident2")
    field(admin, "password").fill(pw_local)
    field(admin, "org").select_option(label="Resident accounts")
    field(admin, "person").select_option(index=1)
    save(admin)
    resident = b.new_page(viewport=dict(width=390, height=844))
    resident.add_init_script("if (!localStorage.lang) localStorage.lang='en'")
    resident.on("pageerror", lambda e: errors.append(str(e)))
    resident.goto(URL + "/auth/login")
    resident.locator("input[name=handle]").fill("resident2")
    resident.locator("input[name=password]").fill(pw_local)
    resident.locator("form .primary").click()
    resident.wait_for_selector(".work")
    resident.locator("a.tr").click()
    button(resident, "Add evidence")
    source = {
        "name": "fictional.txt",
        "mimeType": "text/plain",
        "buffer": "Dëshmi".encode(),
    }
    field(resident, "document").set_input_files(source)
    save(resident, "Fictional residence extract supplied in person")
    resident.locator(".caseGrid a.item").filter(
        has_text="Residence certificate"
    ).last.click()
    button(resident, "Request correction")
    save(resident, "Please check the recorded district")
    print("New linked resident account, evidence and request passed")
    health = user("health")
    view(health, route)
    issue(health, "notice")
    view(civil, route)
    civil.locator(".issue").filter(has_text="Identity mismatch").get_by_role(
        "button", name="Record finding"
    ).click()
    field(civil, "confirm").check()
    save(civil, "Hospital notice belongs to another file")
    civil.locator(".caseGrid a.item").filter(
        has_text="Residence certificate"
    ).last.click()
    button(civil, "Correct")
    field(civil, "issue").select_option(index=1)
    field(civil, "evidence").select_option(index=1)
    field(civil, "confirm").check()
    save(civil, "Changed district after checking register")
    civil.wait_for_selector(".task")
    expect(civil.locator(".task")).to_have_count(2)
    view(verifier, route)
    verifier.locator(".task a.outline").first.click()
    check(verifier)
    verifier.get_by_text("Compare a file").click()
    compare = verifier.locator(".certificate input[type=file]")
    compare.set_input_files(source)
    expect(verifier.locator(".certificate [role=status]")).to_have_text(
        "Integrity matched"
    )
    compare.set_input_files(source | {"buffer": b"Altered"})
    expect(verifier.locator(".certificate [role=status]")).to_have_text(
        "Integrity mismatch"
    )
    view(civil, route)
    expect(civil.locator(".task").first).to_contain_text(
        "Independent check · Integrity matched"
    )
    shot(civil, "impact")
    replacement_id = next(
        x["id"]
        for x in civil.request.get(URL + "/api/work").json()["entries"]
        if x["version"] == 2
    )
    view(civil, "impact/" + str(replacement_id))
    expect(civil.locator(".responseLine")).to_have_count(2)
    civil.locator(".destinations button").last.click()
    expect(civil.locator(".unchanged .item")).to_have_count(1)
    button(civil, "Zoom in")
    button(civil, "Fit graph")
    shot(civil, "branches")
    civil.locator(".trace a[href$='/compare']").click()
    civil.locator(".comparison").wait_for()
    shot(civil, "differences")
    for actor in [pension, social]:
        view(actor, route)
        actor.locator(".task a.outline").first.click()
        check(actor)
        button(actor, "Acknowledge")
        save(actor)
        button(actor, "Reassess decision")
        field(actor, "outcome").select_option("amend")
        save(actor)
    view(verifier, route)
    verifier.locator(".caseGrid a.item").filter(
        has_text="Residence certificate"
    ).last.click()
    check(verifier)
    expect(verifier.locator(".proof")).to_contain_text("Superseded")
    view(civil, route)
    button(civil, "Resolve case")
    save(civil)
    button(civil, "Archive")
    save(civil)
    with civil.expect_download() as downloaded:
        button(civil, "Export evidence package")
    export = Path(".local") / (key + "-export.json")
    downloaded.value.save_as(export)
    print("Archived, exported", export)
    view(resident, route)
    outcomes = resident.request.get(URL + "/api/work").json()["reviews"]
    assert len(outcomes) == 2 and all(
        x["outcome"] and x["acknowledgement"] for x in outcomes
    )
    button(resident, "File appeal")
    save(resident, "Request a second look after archival")
    expect(resident.locator(".pageTitle")).to_contain_text("Disputed")
    # Check office provisioning and access termination through actual controls.
    view(admin, "team")
    button(admin, "New organization")
    field(admin, "name").fill("Review office south")
    field(admin, "role").select_option("social")
    save(admin)
    button(admin, "New account")
    field(admin, "handle").fill("south01")
    field(admin, "password").fill(secrets.token_urlsafe(16))
    field(admin, "org").select_option(label="Review office south")
    save(admin)
    row = admin.locator(".office").filter(has_text="Review office south")
    admin.on("dialog", lambda dialog: dialog.accept())
    for label in ["Disable account", "Enable account"]:
        row.get_by_role("button", name=label).click()
    expect(row.get_by_role("button", name="Disable account")).to_be_visible()
    view(civil, route)
    button(civil, "Remove verifier access")
    field(civil, "org").select_option(index=1)
    save(civil, "End temporary verification access")
    verifier.reload()
    expect(verifier.locator(".work")).to_contain_text("Record unavailable.")
    button(civil, "Assign office")
    field(civil, "org").select_option(label="Review office south")
    save(civil)
    button(civil, "Priority")
    field(civil, "priority").select_option("urgent")
    save(civil)
    button(civil, "Internal note")
    save(civil, "Internal service check")
    button(civil, "Timeline")
    expect(civil.locator(".timeline")).to_contain_text("Internal service check")
    view(resident, route)
    button(resident, "Timeline")
    expect(resident.locator(".timeline")).not_to_contain_text("Internal service check")
    # A separate certificate without dependent decisions can be renewed and revoked.
    view(civil, route)
    issue(civil, "civil")
    civil.locator(".caseGrid a.item").first.click()
    button(civil, "Renew")
    field(civil, "expires").fill("2035-05-01")
    field(civil, "confirm").check()
    save(civil, "Review and extend the new municipal extract")
    civil.locator(".caseGrid a.item").first.click()
    button(civil, "Revoke")
    field(civil, "confirm").check()
    save(civil, "Municipal extract returned by the applicant")
    civil.locator(".caseGrid a.item").first.click()
    expect(civil.locator(".pageTitle")).to_contain_text("Revoked")
    check(civil)
    assert not civil.get_by_role("button", name="Record decision", exact=True).count()
    print("Renewal, revocation and integrity check of revoked copy passed")
    view(admin, "team")
    admin.locator("h3 a").filter(has_text="Review office south").first.click()
    admin.locator(".invite summary").click()
    admin.locator(".invite input[type=checkbox]").check()
    button(admin, "Create invitation")
    token = admin.locator(".invite input[readonly]").input_value()
    invited = b.new_page()
    invited.add_init_script("if (!localStorage.lang) localStorage.lang='en'")
    invited.goto(URL + "/auth/invite")
    invited.locator(".join input[name=token]").fill(token)
    invited.locator(".join input[name=handle]").fill("office.manager")
    manager_secret = secrets.token_urlsafe(17)
    invited.locator(".join input[name=password]").fill(manager_secret)
    invited.locator(".join .primary").click()
    invited.locator(".join [role=status]").wait_for()
    invited.goto(URL + "/auth/login")
    invited.locator("input[name=handle]").fill("office.manager")
    invited.locator("input[name=password]").fill(manager_secret)
    invited.locator("form .primary").click()
    invited.locator('.rail a[href="/admin/organizations"]').click()
    expect(invited.locator(".office")).to_have_count(1)
    expect(invited.locator(".office")).to_contain_text("south01")
    expect(invited.get_by_role("button", name="New organization")).to_have_count(0)
    print("Named assignment and organization-scoped onboarding passed")
    view(civil, "alerts")
    civil.get_by_role("button", name="Mark read", exact=True).first.click()
    civil.wait_for_timeout(700)
    button(civil, "Mark all read")
    expect(civil.get_by_role("button", name="Mark all read")).to_be_disabled()
    button(civil, "Sign out")
    civil.wait_for_selector("input[name=handle]")
    assert civil.request.get(URL + "/api/work").status == 401
    print(
        "Office, membership, assignment, verifier removal, note privacy, notifications and logout passed"
    )
    assert not errors, errors
    b.close()
    if live:
        from verify import check as verify_all

        assert verify_all(json.loads(export.read_text(encoding="utf-8"))["events"])
server.should_exit = True
print("Full Chrome workflow passed in", "live" if live else "demo", "mode")
