# OneDrive in the app: choosing it on the connect screen, notes saved in Apps › Klad, then copying
# everything to Google Drive and switching. Run against a fresh server: FRESH=1 node ... test/serve.mjs
import json, time, re
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8787/'
def od(): time.sleep(0.6); return json.load(open('/tmp/od.json'))
def gd(): time.sleep(0.6); return json.load(open('/tmp/drive.json'))
def data(c): return json.loads(re.search(r'CDATA\[(.*?)\]\]', c, re.S).group(1))
def pen(cdp, A, pts):
    bx = A.locator('#page').bounding_box(); s = bx['width'] / 794
    P = [(bx['x'] + x * s, bx['y'] + y * s) for x, y in pts]
    cdp.send('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': P[0][0], 'y': P[0][1], 'button': 'left', 'clickCount': 1, 'pointerType': 'pen', 'force': .5})
    for x, y in P[1:]: cdp.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': x, 'y': y, 'button': 'left', 'buttons': 1, 'pointerType': 'pen', 'force': .5})
    cdp.send('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': P[-1][0], 'y': P[-1][1], 'button': 'left', 'clickCount': 1, 'pointerType': 'pen'})
    A.wait_for_timeout(150)

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1000, 'height': 1100}); A = ctx.new_page(); ca = ctx.new_cdp_session(A)
    errs = []; A.on('pageerror', lambda e: errs.append(str(e)))
    A.goto(URL); A.wait_for_selector('#connect:not([hidden])')
    print('connect screen:', A.inner_text('#connect h1'), '|', A.locator('[data-connect]').all_inner_texts())
    assert A.locator('[data-connect]').all_inner_texts() == ['Google Drive', 'OneDrive']
    with A.expect_request(lambda r: '/auth/onedrive/start' in r.url): A.click('[data-connect=onedrive]')
    # (Microsoft's sign-in screens are skipped here.)
    A.goto(URL + 'test/connect?onedrive=M&active=1'); A.goto(URL + '?connected=onedrive')
    A.wait_for_selector('#library:not([hidden])'); A.wait_for_timeout(500)
    print('status:', A.inner_text('#library [data-status]'), '| toast:', A.inner_text('#toast'))
    assert 'OneDrive' in A.inner_text('#library [data-status]')

    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Site visits'); A.click('dialog button[type=submit]')
    A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(500)
    pen(ca, A, [(100 + t * 6, 300) for t in range(40)])
    A.click('#page-name'); A.fill('dialog input[name=name]', 'Penrith'); A.click('dialog button[type=submit]')
    A.wait_for_timeout(4000)
    items = od()
    nb = [f for f in items if f['name'] == 'Site visits' and not f['deleted']][0]
    app = [f for f in items if f.get('approot')][0]
    assert nb['parent'] == app['id'], 'notebook in Apps › Klad'
    page = [f for f in items if f['parent'] == nb['id'] and f['name'].endswith('.svg') and not f['deleted']]
    assert [f['name'] for f in page] == ['Penrith · 1.svg'], [f['name'] for f in page]
    assert len(data(page[0]['content'])['strokes']) == 1
    print('OneDrive:', [f['name'] for f in items if not f['deleted'] and f['owner'] == 'M'])
    assert not [f for f in gd() if f['name'] == 'Site visits'], 'nothing in Google Drive'

    # Copy everything to Google Drive: connect it first (sign-in skipped), then copy and switch.
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.click('#pages-back'); A.wait_for_selector('#library:not([hidden])')
    A.click('#lib-more'); A.locator('.menu button', has_text='Copy everything to Google Drive').click()
    A.wait_for_selector('dialog[open]'); print('dialog:', A.inner_text('dialog[open] h2') if A.locator('dialog[open] h2').count() else '')
    A.click('dialog button[type=submit]') if False else A.keyboard.press('Escape')
    A.goto(URL + 'test/connect?user=me@example.com&refresh=rt1'); A.goto(URL + '?connected=google')
    A.wait_for_selector('dialog[open]'); A.wait_for_timeout(300)
    print('copy dialog:', A.inner_text('dialog[open]').split('\n')[0])
    A.click('dialog[open] button[type=submit]')
    A.wait_for_selector('dialog[open] >> text=Copied to Google Drive', timeout=20000)
    print('copied:', A.inner_text('dialog[open] p'))
    A.click('dialog[open] button[type=submit]')
    A.wait_for_selector('#library:not([hidden])'); A.wait_for_timeout(800)
    print('status after switching:', A.inner_text('#library [data-status]'))
    assert 'Google Drive' in A.inner_text('#library [data-status]')
    d = gd()
    gnb = [f for f in d if f['name'] == 'Site visits' and not f['trashed']]
    assert gnb, 'notebook copied to Google Drive'
    gp = [f for f in d if gnb[0]['id'] in f['parents'] and f['name'].endswith('.svg')]
    assert [f['name'] for f in gp] == ['Penrith · 1.svg'] and len(data(gp[0]['content'])['strokes']) == 1
    gm = json.loads([f for f in d if gnb[0]['id'] in f['parents'] and f['name'] == '_notebook.json'][0]['content'])
    assert list(gm['notes'].values())[0]['pages'] == [gp[0]['id']], gm
    # The copied note opens from Google Drive.
    A.locator('.nb-open', has_text='Site visits').first.click() if A.locator('.nb-open').count() else A.locator('[data-open]').nth(1).click()
    A.wait_for_timeout(1200)
    labels = A.locator('.pg-name').all_inner_texts()
    print('notes in Google Drive copy:', labels)
    assert labels == ['Penrith (1)'], labels
    # OneDrive still has its copy.
    assert [f for f in od() if f['name'] == 'Penrith · 1.svg' and not f['deleted']]
    b.close()
print('errors', errs)
assert not errs
