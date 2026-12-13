"""Read-only case checks for the operator after a review service restart."""

import json, os, re, uuid
from pathlib import Path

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

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    civil = b.new_page(viewport=dict(width=1366, height=681))
    civil.add_init_script("if (!localStorage.lang) localStorage.lang='en'")
    civil.set_default_timeout(60000)
    assert civil.request.get(URL + "/api/health").json() == dict(
        ok=True, mode="live", environment="review"
    )
    login(civil, "civil")
    d = civil.request.get(URL + "/api/work").json()
    c = next(
        c
        for c in d["cases"]
        if c["title"] == "Residence review · synthetic" and c["state"] == "resolved"
    )
    r = [a for a in d["reviews"] if a["cid"] == c["id"]]
    assert len(r) == 2 and all(a["outcome"] and a["acknowledgement"] for a in r)
    assert not d["users"] and not d["security"]
    assert (
        civil.request.post(
            URL + "/api/orgs",
            data={"name": "Restricted", "role": "civil"},
            headers={
                "X-JetaLink": "1",
                "Origin": URL,
                "Idempotency-Key": str(uuid.uuid4()),
            },
        ).status
        == 403
    )
    assert (
        civil.request.post(
            URL + "/api/seen",
            data={},
            headers={
                "X-JetaLink": "1",
                "Origin": "https://example.invalid",
                "Idempotency-Key": str(uuid.uuid4()),
            },
        ).status
        == 403
    )
    civil.goto(URL + "/dashboard/reconciliation")
    civil.wait_for_selector(".reviewCounts")
    civil.evaluate("window.scrollTo(0,820)")
    assert civil.locator(".rail").bounding_box()["y"] == 0
    civil.get_by_label("Toggle sidebar").click()
    assert civil.locator(".rail").bounding_box()["width"] < 100
    civil.get_by_label("Toggle sidebar").click()
    assert not civil.get_by_text("Aa", exact=True).count()
    civil.goto(URL + "/dashboard/reconciliation/" + str(r[0]["replacement"]))
    civil.locator(".viewbox").wait_for()
    shot(civil, "online-resolved")
    civil.goto(URL + "/dashboard/certificates/" + str(r[0]["source"]))
    civil.locator(".qr summary").click()
    assert civil.locator(".qr svg").count()
    with civil.expect_download() as downloaded:
        civil.get_by_role("button", name="Public receipt").click()
    receipt = json.loads(downloaded.value.path().read_text())
    assert sorted(receipt) == ["commitment", "tar", "version"]
    shared = civil.locator(".qr a").evaluate("link => link.href")
    assert shared.startswith(URL + "/verify/") and "#" not in shared
    public = b.new_page(viewport=dict(width=390, height=844))
    public.add_init_script("if (!localStorage.lang) localStorage.lang='en'")
    public.set_default_timeout(60000)
    public.goto(shared)

    def check(ok=True):
        public.get_by_role("button", name="Check integrity").click()
        expect(public.locator(".proof h3")).to_have_text(
            "Integrity matched" if ok else "Integrity mismatch", timeout=40000
        )

    check()
    expect(public.locator(".proof")).to_contain_text("Superseded")
    public.locator(".proof summary").click()
    expect(public.locator(".hash").last).to_contain_text("getChecksum(0)")
    shot(public, "online-receipt")
    public.locator(".drop input").set_input_files(downloaded.value.path())
    check()
    public.locator(".drop input").set_input_files(
        dict(
            name="altered.json",
            mimeType="application/json",
            buffer=json.dumps(receipt | {"commitment": "0x" + "0" * 64}).encode(),
        )
    )
    check(False)
    public.locator(".drop input").set_input_files(
        dict(name="bad.json", mimeType="application/json", buffer=b"bad")
    )
    public.locator(".toast.error").wait_for()
    public.goto(URL + "/")
    public.locator(".hero").wait_for()
    public.locator(".languages summary").click()
    public.keyboard.press("ArrowDown")
    public.keyboard.press("ArrowDown")
    public.keyboard.press("Enter")
    expect(public.locator("html")).to_have_attribute("lang", "sq")
    public.reload()
    expect(public.locator("html")).to_have_attribute("lang", "sq")
    assert public.evaluate("document.documentElement.scrollWidth<=innerWidth")
    for url in [
        "home",
        "solutions",
        "developers",
        "verify",
        "pilot",
        "sign",
        "trust",
        "how",
    ]:
        public.goto(URL + path_for(url))
        public.locator("main h1").first.wait_for()
        assert "#" not in public.url
        assert public.evaluate("document.documentElement.scrollWidth<=innerWidth"), url
    civil.get_by_role("button", name="Sign out", exact=True).click()
    civil.wait_for_selector("input[name=handle]")
    b.close()
    print(
        "Public HTTPS restart, restricted operations, fixed rail, QR link, receipt upload, tamper, error and mobile SQ passed"
    )
