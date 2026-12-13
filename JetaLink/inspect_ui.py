"""Check the seeded local preview, without modifying its case records."""

from pathlib import Path
import os, json
from playwright.sync_api import sync_playwright, expect
from PIL import Image

URL = os.getenv("APP_URL", "http://127.0.0.1:8126")
root = Path(os.getenv("REVIEW_DIR", "review"))
root.mkdir(exist_ok=True)
Path("../.research").mkdir(exist_ok=True)


routes = json.loads(Path("src/routes.json").read_text(encoding="utf8"))


def path_for(route):
    name, _, record = route.partition("/")
    return routes[name].replace(":id", record)


def login(page, role, path="/auth/login"):
    account = next(
        x.split()
        for x in Path(os.getenv("ACCOUNTS", ".local/reconcile-local-live-accounts.txt"))
        .read_text(encoding="utf8")
        .splitlines()
        if x.split()[0] == role
    )
    page.goto(URL + path)
    page.locator("input[name=handle]").fill(account[0])
    page.locator("input[name=password]").fill(account[1])
    page.locator("form .primary").click()
    page.wait_for_selector(".work", timeout=60000)


def check_navigation(browser):
    page = browser.new_page()
    page.add_init_script("if (!localStorage.lang) localStorage.lang='en'")
    page.goto(URL + "/#product")
    expect(page).to_have_url(URL + "/product")
    page.locator('header a[href="/solutions"]').click()
    expect(page).to_have_url(URL + "/solutions")
    page.go_back()
    expect(page).to_have_url(URL + "/product")
    page.go_forward()
    expect(page).to_have_url(URL + "/solutions")
    page.reload()
    page.locator(".library h1").wait_for()
    path = "/dashboard/reconciliation"
    login(page, "civil", path)
    expect(page).to_have_url(URL + path)
    page.locator(".queueGroup a[href^='/dashboard/reconciliation/']").first.click()
    page.locator(".viewbox").wait_for()
    direct = page.url
    page.reload()
    page.locator(".viewbox").wait_for()
    expect(page).to_have_url(direct)
    page.goto(URL + "/admin/audit")
    expect(page.locator(".work .notice")).to_be_visible()
    assert not page.locator(".work .deskPanel").count()
    page.close()


def shot(page, name):
    page.evaluate("document.fonts.ready")
    if "registry" in name or "monitor" in name:
        page.locator(".deskPanel button:enabled").first.wait_for()
    path = root / (name + ".png")
    page.screenshot(path=path, full_page=True)
    im = Image.open(path)
    im.thumbnail((980, 800))
    im.save(Path("../.research") / (name + ".png"))


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1440, "height": 920})
        page.add_init_script("if (!localStorage.lang) localStorage.lang='en'")
        problems = []
        page.on("pageerror", lambda e: problems.append(str(e)))
        cdp = page.context.new_cdp_session(page)
        cdp.send("Performance.enable")
        check_navigation(browser)
        page.goto(URL)
        page.set_default_timeout(60000)
        page.wait_for_selector(".example")
        shot(page, "public")
        page.locator(".seg button").first.click()
        expect(page.locator(".seg button").first).to_have_attribute(
            "aria-pressed", "true"
        )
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
        page.get_by_role("button", name="Check integrity", exact=True).click()
        page.wait_for_selector(".proof")
        expect(page.locator(".proof h3")).to_have_text("Integrity matched")
        shot(page, "public-proof")
        page.get_by_text("Enter manually").click()
        page.locator("textarea").fill("{}")
        expect(page.locator(".proof")).to_have_count(0)
        page.get_by_role("button", name="Check integrity", exact=True).click()
        expect(page.locator(".toast.error")).to_be_visible()
        login(page, "civil")
        shot(page, "desk")
        assert page.locator(".rail").evaluate(
            "e=>getComputedStyle(e).position==='fixed'&&getComputedStyle(e).scrollbarWidth==='none'"
        )
        for size in [(1280, 720), (1366, 768), (1024, 640)]:
            page.set_viewport_size(dict(width=size[0], height=size[1]))
            assert page.locator(".rail").evaluate(
                "e=>getComputedStyle(e).position==='fixed'&&getComputedStyle(e).scrollbarWidth==='none'"
            )
            page.evaluate("window.scrollTo(0,600)")
            assert page.locator(".rail").bounding_box()["y"] == 0
            page.locator(".rail .diagnostic").scroll_into_view_if_needed()
            expect(page.locator(".rail .diagnostic")).to_be_in_viewport()
            page.evaluate("window.scrollTo(0,0)")
        page.set_viewport_size(dict(width=1440, height=920))
        if page.get_by_role("button", name="Show all", exact=False).count():
            page.get_by_role("button", name="Show all", exact=False).first.click()
            page.get_by_role("button", name="Show fewer").click()
        page.keyboard.press("Control+k")
        page.locator(".finder input").fill("residence")
        page.locator(".finder .item").first.wait_for()
        page.keyboard.press("Escape")
        expect(page.locator(".finder")).not_to_be_visible()
        page.goto(URL + "/dashboard/reports")
        page.locator(".bars button").first.click()
        page.get_by_label("Period", exact=True).select_option("14")
        expect(page.locator(".bars button")).to_have_count(14)
        page.goto(URL + "/dashboard")
        data = page.request.get(URL + "/api/work").json()
        case = next(x for x in data["cases"] if x["state"] == "disputed")
        evidence = next(x for x in data["entries"] if x["version"] == 2)
        page.locator('.breakdown a[href="/dashboard/cases?status=disputed"]').click()
        expect(page.locator("a.tr")).to_have_count(
            sum(x["state"] == "disputed" for x in data["cases"])
        )
        page.locator(".tools input[type=search]").fill("not-a-real-jl-id")
        expect(page.locator("a.tr")).to_have_count(0)
        page.goto(URL + "/dashboard/certificates")
        if len(data["entries"]) > 8:
            page.get_by_role("button", name="Next", exact=True).click()
            expect(page.locator(".pager small")).to_contain_text("9–")
            page.get_by_role("button", name="Previous", exact=True).click()
        page.get_by_label("Filter", exact=True).select_option("residence")
        page.get_by_label("Record status").select_option("historical")
        expect(page.locator(".ledger a.tr")).to_have_count(1)
        page.get_by_label("Sort", exact=True).select_option("old")
        route = "case/" + str(case["id"])
        target = "entry/" + str(evidence["id"])
        page.add_init_script(path="node_modules/axe-core/axe.min.js")
        count = 0
        for width, height in [(1440, 920), (390, 844), (820, 1180)]:
            page.set_viewport_size(dict(width=width, height=height))
            for r in [
                "product",
                "solutions",
                "developers",
                "about",
                "contact",
                "terms",
                "privacy",
                "monitor",
                "settings",
                "registry",
                "network",
                "directory/" + str(case["person"]),
                "residents",
                "trust",
                "help",
                "institutions",
                "insights",
                "compare/" + str(evidence["id"]),
                "impact/" + str(evidence["id"]),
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
                response = page.goto(URL + path_for(r))
                assert response.ok, (r, response.status)
                page.wait_for_selector("main h1")
                assert "#" not in page.url and not page.locator('a[href^="#"]').count()
                page.wait_for_timeout(190)
                if page.locator(".bar").count():
                    assert page.locator(".bar .quick").count() == 1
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
        page.goto(URL + path_for("compare/" + str(evidence["id"])))
        page.get_by_role("button", name="Changes only").click()
        expect(page.locator(".fieldCompare:not(.delta)")).to_have_count(0)
        page.goto(URL + "/dashboard/reconciliation")
        page.get_by_label("Review stage").select_option("receipt")
        page.locator(".queueGroup a[href^='/dashboard/reconciliation/']").first.click()
        page.locator(".responseLine").first.wait_for()
        page.goto(URL + "/dashboard/reconciliation/" + str(evidence["id"]))
        if len([r for r in data["reviews"] if r["replacement"] == evidence["id"]]) > 1:
            page.locator(".destinations button").last.click()
            expect(page.locator(".destinations button").last).to_have_attribute(
                "aria-pressed", "true"
            )
            expect(page.locator(".unchanged")).to_be_visible()
        page.get_by_label("Language", exact=True).click()
        page.get_by_role("button", name="Shqip").click()
        page.set_viewport_size(dict(width=390, height=844))
        page.wait_for_timeout(200)
        shot(page, "sq-impact")
        if page.evaluate("document.documentElement.scrollWidth") > 390:
            problems.append("sq overflow")
        page.set_viewport_size(dict(width=820, height=1180))
        page.get_by_label("Menyja").click()
        page.locator('.rail a[href="/dashboard/cases"]').click()
        expect(page.locator("h1")).to_have_text("Rastet")
        page.reload()
        expect(page.locator("h1")).to_have_text("Rastet")
        shot(page, "sq")
        page = browser.new_page(viewport=dict(width=390, height=844))
        page.add_init_script("if (!localStorage.lang) localStorage.lang='en'")
        page.goto(URL + "/auth/login")
        page.get_by_label("Show password").click()
        expect(page.locator("input[name=password]")).to_have_attribute("type", "text")
        page.get_by_label("Hide password").click()
        page.locator("input[name=handle]").fill("nonexistent.audit")
        page.locator("input[name=password]").fill("invalid test input")
        page.locator("form .primary").click()
        expect(page.locator("form [role=alert]")).to_be_visible(timeout=20000)
        page.locator(".navToggle").click()
        expect(
            page.locator("header a[href='/trust'],header a[href='/developers']")
        ).to_have_count(0)
        page.locator("header a[href='/product']").click()
        page.locator("footer a[href='/trust']").click()
        page.locator("footer a[href='/help']").click()
        page.locator(".guide summary").first.click()
        expect(page.locator(".guide details").first).to_have_attribute("open", "")
        login(page, "citizen")
        shot(page, "resident")
        page = browser.new_page(viewport=dict(width=1280, height=820))
        page.add_init_script("if (!localStorage.lang) localStorage.lang='en'")
        login(page, "admin")
        page.locator(".rail a[href='/admin/organizations']").click()
        shot(page, "admin")
        page.locator(".office h3 a").first.click()
        page.wait_for_selector(".directory")
        shot(page, "office")
        page.goto(URL + "/admin/audit")
        page.locator(".deskPanel").first.wait_for()
        shot(page, "security")
        page.locator(".rail a[href='/admin/organizations']").click()
        page.get_by_role("button", name="New organization").click()
        page.locator("dialog[open]").wait_for()
        page.keyboard.press("Escape")
        page.wait_for_selector("dialog[open]", state="hidden")
        print(count, "axe scans", problems)
        browser.close()
        assert not problems
