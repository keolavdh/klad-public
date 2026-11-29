import json, time, re
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8787/'
errs = []
def load(f): time.sleep(0.7); return json.load(open(f))
def fake_oauth(route):
    # Skip the real Google / Microsoft sign-in page: send the browser straight back to the callback.
    res = route.fetch(max_redirects=0)
    q = parse_qs(urlparse(res.headers['location']).query)
    route.fulfill(status=302, headers={'location': q['redirect_uri'][0] + '?code=x&state=' + q['state'][0], 'set-cookie': res.headers['set-cookie']})
def setup(ctx):
    ctx.route(re.compile(r'.*/auth/(google|onedrive)/start$'), fake_oauth)
def pen(page, cdp, pts):
    bx = page.locator('#c-live').bounding_box(); s = bx['width'] / 794
    P = [(bx['x'] + x * s, bx['y'] + y * s) for x, y in pts]
    cdp.send('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': P[0][0], 'y': P[0][1], 'button': 'left', 'clickCount': 1, 'pointerType': 'pen', 'force': .5})
    for x, y in P[1:]: cdp.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': x, 'y': y, 'button': 'left', 'buttons': 1, 'pointerType': 'pen', 'force': .5})
    cdp.send('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': P[-1][0], 'y': P[-1][1], 'button': 'left', 'clickCount': 1, 'pointerType': 'pen'})
def strokes_in(content): return len(json.loads(content.split('<![CDATA[')[1].split(']]>')[0])['strokes'])

with sync_playwright() as p:
    b = p.chromium.launch()
    A_ctx = b.new_context(viewport={'width': 1194, 'height': 834}, service_workers='block'); setup(A_ctx)
    A = A_ctx.new_page(); A.on('pageerror', lambda e: errs.append('A ' + str(e)))
    ca = A_ctx.new_cdp_session(A)
    A.goto(URL)
    A.wait_for_selector('#connect:not([hidden])')
    A.screenshot(path='/tmp/shots/s1-connect.png')
    A.click('[data-connect="onedrive"]')
    A.wait_for_selector('#library:not([hidden])')
    A.wait_for_timeout(300)
    print('pill:', A.inner_text('#library [data-status]'), '| where:', A.inner_text('#where'))
    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Physics'); A.click('dialog button[type=submit]')
    A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(500)
    pen(A, ca, [(150 + t * 4, 200) for t in range(40)])
    pen(A, ca, [(150 + t * 4, 260) for t in range(40)])
    A.wait_for_timeout(3500)
    od = [i for i in load('/tmp/onedrive.json') if i['name'] == 'Page 1.svg' and not i['deleted']]
    assert od and strokes_in(od[0]['content']) == 2, od
    print('OneDrive page saved with 2 strokes; pill:', A.inner_text('#editor [data-status]'))

    # connect Google and turn on backup
    A.click('#back'); A.wait_for_selector('.nb')
    A.click('#lib-more'); A.click('[data-a="storage"]')
    A.wait_for_selector('#storage-body')
    A.screenshot(path='/tmp/shots/s2-storage.png')
    A.click('[data-act="connect"][data-p="google"]')
    A.wait_for_selector('#library:not([hidden])'); A.wait_for_timeout(300)
    print('toast:', A.inner_text('#toast'))
    A.click('#lib-more'); A.click('[data-a="storage"]'); A.wait_for_selector('#storage-body')
    A.click('[data-act="backup"][data-p="google"]')
    A.wait_for_selector('text=copied to Google Drive', timeout=10000)
    A.screenshot(path='/tmp/shots/s3-backup-on.png')
    g = [f for f in load('/tmp/drive.json') if f['name'] == 'Page 1.svg']
    assert g and strokes_in(g[0]['content']) == 2
    print('Backup copy in Google Drive: ok')
    A.click('dialog button[type=submit]')

    # device B: opens notebook, goes offline, writes
    B_ctx = b.new_context(viewport={'width': 1194, 'height': 834}, service_workers='block'); setup(B_ctx)
    B = B_ctx.new_page(); B.on('pageerror', lambda e: errs.append('B ' + str(e)))
    cb = B_ctx.new_cdp_session(B)
    B.goto(URL); B.wait_for_selector('.nb'); B.click('.nb-open'); B.wait_for_selector('#editor:not([hidden])'); B.wait_for_timeout(800)
    B_ctx.set_offline(True)
    pen(B, cb, [(150 + t * 4, 330) for t in range(40)])
    B.wait_for_timeout(2500)
    print('B offline pill:', B.inner_text('#editor [data-status]'))

    # A switches sync to Google Drive
    A.click('#lib-more'); A.click('[data-a="storage"]'); A.wait_for_selector('#storage-body')
    A.click('[data-act="switch"][data-p="google"]')
    A.click('dialog button[type=submit]')
    A.wait_for_selector('text=Notes now sync with Google Drive', timeout=20000); A.wait_for_timeout(500)
    print('after switch: pill', A.inner_text('#library [data-status]'), '| toast:', A.inner_text('#toast'), '| where:', A.inner_text('#where'))

    # B comes back online: should move its unsaved page across to Google Drive
    B_ctx.set_offline(False)
    B.evaluate("window.dispatchEvent(new Event('online'))")
    B.wait_for_timeout(6000)
    print('B pill:', B.locator('[data-status]:visible').inner_text(), '| B page', B.inner_text('#page-count'))
    g = [f for f in load('/tmp/drive.json') if f['name'] == 'Page 1.svg' and not f['trashed']]
    n = strokes_in(g[0]['content'])
    print('Google Drive Page 1 strokes:', n)
    assert n == 3, n
    # and the OneDrive backup follows
    od = [i for i in load('/tmp/onedrive.json') if i['name'] == 'Page 1.svg' and not i['deleted']]
    print('OneDrive backup Page 1 strokes:', strokes_in(od[0]['content']))
    B.screenshot(path='/tmp/shots/s4-deviceB.png')
    b.close()
print('errors:', errs)
