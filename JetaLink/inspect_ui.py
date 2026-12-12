from playwright.sync_api import sync_playwright
from pathlib import Path
import json
Path("../.research").mkdir(exist_ok=True)
from PIL import Image
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome')
    page=browser.new_page()
    problems=[]
    page.on("pageerror",lambda error:print(error))
    for w,h in [(1440,940),(390,844),(820,1000)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.goto("http://127.0.0.1:8126/")
        page.wait_for_selector("h1")
        page.evaluate("document.fonts.ready")
        page.add_script_tag(path="node_modules/axe-core/axe.min.js")
        for route in ("home","case","network","citizen","verify","settings","history","registry","overview","pension","civil","social","consular","health"):
            page.evaluate("r=>location.hash=r",route)
            page.wait_for_timeout(130)
            if route in ('home','case','network','verify') and w!=820:
                path='docs/'+route+str(w)+'.png'
                page.screenshot(path=path,full_page=True)
                img=Image.open(path);img.thumbnail((950,700));img.save('../.research/'+route+str(w)+'.png')
            if page.evaluate("document.documentElement.scrollWidth")>w: problems.append(('Overflow',route,w))
            if w!=820:
                errors=page.evaluate("async()=> (await axe.run({runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']})).violations.map(v=>[v.id,v.nodes[0].target])")
                if errors: problems.append((w,route,errors))
    page.set_viewport_size(dict(width=360,height=780))
    page.goto("http://127.0.0.1:8126/#verify")
    if page.locator('select').count() or page.request.get("http://127.0.0.1:8126/api/state").json()['events']:
        page.get_by_text('Check on chain',exact=True).click()
        page.locator('.result').wait_for()
        assert page.evaluate('document.documentElement.scrollWidth')==360
    page.get_by_label("Switch to Albanian").click()
    assert page.locator('html').get_attribute("lang")=='sq'
    page.get_by_label('Menyja').click()
    page.locator('.drawer a[href="#citizen"]').click()
    page.get_by_text('Vetëm simulim',exact=False).wait_for()
    page.reload()
    page.locator('h1').wait_for()
    assert page.locator('html').get_attribute("lang")=='sq'
    browser.close()
    assert not problems,problems
    print('14 routes, 3 widths, 28 axe scans, mobile language and navigation passed')
