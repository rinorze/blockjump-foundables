"""Chrome acceptance test. Set RECORD=1 for paced capture on a disposable live rehearsal."""
from pathlib import Path
import json, os, time
from playwright.sync_api import sync_playwright, expect

record=os.getenv("RECORD")=="1"
folder=Path("../.research/film")
folder.mkdir(exist_ok=True,parents=True)
url=os.getenv("APP_URL","http://127.0.0.1:8126")
timeline=[]
size=dict(width=1440,height=810)
with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome")
    ctx=b.new_context(viewport=size,**(dict(record_video_dir=folder,record_video_size=size) if record else {}))
    a=ctx.new_page()
    start=time.monotonic()
    errors=[]
    a.on('pageerror',lambda e:errors.append(str(e)))
    a.on('dialog',lambda dialog:dialog.accept())
    a.goto(url)
    expect(a.locator('h1')).to_be_visible()
    assert 'local chain' in a.locator('footer').inner_text()
    assert not a.request.get(url+'/api/state').json()['events'], "Use a fresh rehearsal"
    a.evaluate("""()=>{
    const c=document.createElement('div');document.body.append(c)
    c.style='position:fixed;z-index:99;width:26px;height:26px;background:#ffc444a6;border:2px solid #764400;border-radius:50%;left:-100px;top:0;pointer-events:none'
    addEventListener('mousemove',e=>{c.style.left=e.clientX-13+'px';c.style.top=e.clientY-13+'px'})
    addEventListener('mousedown',()=>c.animate([{transform:'scale(.65)'},{transform:'scale(1.7)'},{transform:'scale(1)'}],340))
    }""")
    def pause(n):
        a.wait_for_timeout(n*1000 if record else 100)
    def cue(section,seconds,text):
        if record and timeline:
            wait=timeline[-1][0]+timeline[-1][2]-(time.monotonic()-start)
            if wait>0: pause(wait)
        timeline.append([round(time.monotonic()-start,2),section,seconds,text])
        print(timeline[-1],flush=True)
    def click(loc):
        loc.scroll_into_view_if_needed()
        box=loc.bounding_box()
        a.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2,steps=18 if record else 1)
        pause(.18)
        loc.click()
        pause(.32)
    def nav(page):
        click(a.locator('aside a[href="#'+page+'"]'))
    def button(name):
        click(a.get_by_role('button',name=name,exact=True))
    def save(name):
        a.screenshot(path='docs/'+name+'.png',full_page=True)
    def submit(name):
        with a.expect_response('**/api/action') as response:
            button(name)
        assert response.value.ok,response.value.text()
        expect(a.locator('h1')).to_have_text('Case workspace')
    def check(ok):
        button('Check on chain')
        expect(a.locator('.result h2')).to_contain_text('Integrity matches' if ok else 'Integrity mismatch',timeout=15000)

    cue('Foundables',7,'What happens when a hospital links a death notice to the wrong pensioner?')
    pause(3.6)
    click(a.get_by_text('Explore the case',exact=True))
    cue('Issue',8,'Meet Lule, a fictional resident. A pension officer records her proof of life after a home visit.')
    button('Issue proof of life')
    pause(1)
    submit('Issue proof of life')
    cue('Compellio',7,'The real Compellio Registry anchors a salted commitment on our local chain. Personal details stay off chain.')
    pause(2)
    button('Submit death notification')
    cue('Conflict',8,'The hospital sends zero one four. Her file says zero four one. JetaLink blocks automatic action.')
    submit('Submit death notification')
    expect(a.get_by_text('Automatic action blocked')).to_be_visible()
    save('conflict')
    cue('Civil review',8,'Only the registrar can reconcile these records. A mismatched identity prevents confirmation of death.')
    button('Correct the record')
    assert a.get_by_role('button',name='Correct the record').is_disabled()
    pause(2)
    click(a.get_by_role('checkbox'))
    cue('Correction',8,'The officer corrects the link. Version two preserves the original notification for independent review.')
    submit('Correct the record')
    nav('network')
    save('pending')
    cue('Decisions',8,'Each institution must respond separately. Pensions records its decision to maintain the existing status.')
    click(a.locator('.graph a[href="#pension"]'))
    submit('Maintain pension status')
    cue('Receipts',9,'Social services closes the family alert. Healthcare acknowledges the correction. Each response gets its own proof.')
    button('Close family alert')
    submit('Close family alert')
    button('Acknowledge correction')
    submit('Acknowledge correction')
    cue('Citizen view',7,'All three responses are in. The simulated citizen portal shows what changed without another office visit.')
    nav('citizen')
    save('portal')
    pause(2)
    nav('history')
    cue('History',8,'A verifier can inspect the earlier medical notice, even after the correction. Here is version one.')
    with a.expect_download() as download:
        button('Export evidence')
    download.value.save_as(folder/'case.json')
    click(a.locator('.row').filter(has_text='Medical death notice'))
    check(True)
    expect(a.locator('.result h2')).to_contain_text('Historical')
    save('historical')
    cue('Verification',9,'Now check version two. The calculated checksum matches the Registry and a direct read from the smart contract.')
    a.locator('select').select_option(index=2)
    pause(.6)
    check(True)
    save('match')
    cue('Tamper test',8,'Change the person on a copy. The hashes disagree. Integrity fails, and the original stays intact.')
    button('Alter a copy')
    check(False)
    save('mismatch')
    cue('Pilot',9,'Integrity cannot prove an event is true. Our proposed pilot measures correction time and missing responses, with no live payment changes.')
    nav('network')
    save('resolved')
    pause(8.6)
    assert not errors,errors
    ctx.close()
    if record:
        (folder/'video.txt').write_text(str(a.video.path().resolve()))
        (folder/'timeline.json').write_text(json.dumps(timeline))
    b.close()
print('Chrome walkthrough passed')
