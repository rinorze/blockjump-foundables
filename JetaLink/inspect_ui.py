"""Check the seeded local preview, without modifying its case records."""

from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect
from PIL import Image

URL = os.getenv("APP_URL", "http://127.0.0.1:8126")
root = Path("review")
root.mkdir(exist_ok=True)
Path("../.research").mkdir(exist_ok=True)


def login(page, role):
    account = next(
        x.split()
        for x in Path(os.getenv("ACCOUNTS", ".local/reconcile-local-live-accounts.txt"))
        .read_text(encoding="utf8")
        .splitlines()
        if x.split()[0] == role
    )
    page.goto(URL + "/#sign")
    page.locator("input[name=handle]").fill(account[0])
    page.locator("input[name=password]").fill(account[1])
    page.locator("form .primary").click()
    page.wait_for_selector(".work")


def shot(page, name):
    page.evaluate("document.fonts.ready")
    path = root / (name + ".png")
    page.screenshot(path=path, full_page=True)
    im = Image.open(path)
    im.thumbnail((980, 800))
    im.save(Path("../.research") / (name + ".png"))


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1440, "height": 920})
        problems = []
        page.on("pageerror", lambda e: problems.append(str(e)))
        cdp = page.context.new_cdp_session(page)
        cdp.send("Performance.enable")
        page.goto(URL)
        page.wait_for_selector(".example")
        shot(page, "public")
        stats = cdp.send("Performance.getMetrics")["metrics"]
        print(
            "Chrome startup",
            {
                x["name"]: round(x["value"], 4)
                for x in stats
                if x["name"] in ("ScriptDuration", "LayoutDuration", "Nodes")
            },
        )
        print(
            "Page load (ms)",
            page.evaluate("performance.getEntriesByType('navigation')[0].loadEventEnd"),
        )
        page.locator(".example").click()
        page.locator("main .primary").click()
        page.wait_for_selector(".proof")
        expect(page.locator(".proof h3")).to_have_text("Integrity matched")
        shot(page, "public-proof")
        page.locator("textarea").fill("{}")
        expect(page.locator(".proof")).to_have_count(0)
        page.locator("main .primary").click()
        expect(page.locator(".toast.error")).to_be_visible()
        login(page, "civil")
        shot(page, "desk")
        data = page.request.get(URL + "/api/work").json()
        case = next(x for x in data["cases"] if x["state"] == "disputed")
        evidence = next(x for x in data["entries"] if x["version"] == 2)
        page.locator('.breakdown a[href="#cases/disputed"]').click()
        expect(page.locator("a.tr")).to_have_count(
            sum(x["state"] == "disputed" for x in data["cases"])
        )
        page.locator("input[type=search]").fill("not-a-real-jl-id")
        expect(page.locator("a.tr")).to_have_count(0)
        route = "case/" + str(case["id"])
        target = "entry/" + str(evidence["id"])
        page.evaluate(
            Path("node_modules/axe-core/axe.min.js").read_text(encoding="utf-8")
        )
        count = 0
        for width, height in [(1440, 920), (390, 844), (820, 1180)]:
            page.set_viewport_size(dict(width=width, height=height))
            for r in [
                "home",
                "sign",
                "verify",
                "how",
                "pilot",
                "dashboard",
                "cases",
                route,
                "certificates",
                target,
                "reviews",
                "alerts",
                "people",
            ]:
                page.evaluate("r=>location.hash=r", r)
                page.wait_for_timeout(140)
                if width != 820:
                    shot(page, "screen-" + r.split("/")[0] + str(width))
                if page.evaluate("document.documentElement.scrollWidth") > width:
                    problems.append((width, r, "overflow"))
                if width in (390, 820, 1440):
                    count += 1
                    errors = page.evaluate(
                        "async()=> (await axe.run({runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']})).violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary])"
                    )
                    if errors:
                        problems.append((width, r, errors))
                if r == route:
                    page.locator(".tabs button").nth(1).click()
                    if width != 820:
                        shot(page, "graph" + str(width))
                    if page.evaluate("document.documentElement.scrollWidth") > width:
                        problems.append((width, r, "graph overflow"))
        page.get_by_label("Switch to Albanian").click()
        page.get_by_label("Menyja").click()
        page.locator('.rail a[href="#cases"]').click()
        expect(page.locator("h1")).to_have_text("Rastet")
        page.reload()
        expect(page.locator("h1")).to_have_text("Rastet")
        shot(page, "sq")
        page = browser.new_page(viewport=dict(width=390, height=844))
        login(page, "citizen")
        shot(page, "resident")
        page = browser.new_page(viewport=dict(width=1280, height=820))
        login(page, "admin")
        page.locator(".rail a[href='#team']").click()
        shot(page, "admin")
        print(count, "axe scans", problems)
        browser.close()
        assert not problems
