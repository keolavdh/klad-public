import json, math, time, sys
from playwright.sync_api import sync_playwright

URL = 'http://localhost:8787/'
errors = []

def drive_files():
    time.sleep(0.6)
    return json.load(open('/tmp/drive.json'))

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1194, 'height': 834}, device_scale_factor=2, accept_downloads=True)
    page = ctx.new_page()
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    cdp = ctx.new_cdp_session(page)

    def pen_stroke(pts, pressure=0.6, button='left'):
        x, y = pts[0]
        cdp.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': x, 'y': y, 'pointerType': 'pen'})
        cdp.send('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': x, 'y': y, 'button': button, 'clickCount': 1, 'pointerType': 'pen', 'force': pressure})
        for (x, y) in pts[1:]:
            cdp.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': x, 'y': y, 'button': button, 'buttons': 1 if button == 'left' else 2, 'pointerType': 'pen', 'force': pressure})
        cdp.send('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': x, 'y': y, 'button': button, 'clickCount': 1, 'pointerType': 'pen'})

    page.goto(URL)
    page.wait_for_selector('#library:not([hidden])')
    page.screenshot(path='/tmp/shots/1-library-empty.png')

    # create notebook
    page.click('#new-nb')
    page.fill('dialog input[name=name]', 'Physics')
    page.click('dialog [data-cp="#1F7A7A"]')
    page.click('dialog button[type=submit]')
    page.wait_for_selector('#editor:not([hidden])')
    page.wait_for_timeout(500)

    box = page.locator('#page').bounding_box()
    ox, oy = box['x'], box['y']
    sc = box['width'] / 794

    def P(x, y): return (ox + x * sc, oy + y * sc)

    # write a wave with the pen
    pts = [P(130 + t * 4, 200 + 25 * math.sin(t / 6)) for t in range(80)]
    pen_stroke(pts)
    # second stroke, different colour
    page.click('[data-colour="3"]')
    pen_stroke([P(130 + t * 5, 260) for t in range(60)])
    # highlighter
    page.click('.tool[data-tool="hl"]')
    pen_stroke([P(120 + t * 5, 262) for t in range(40)])
    page.wait_for_timeout(200)
    page.screenshot(path='/tmp/shots/2-ink.png')

    strokes = page.evaluate("() => 0")  # placeholder
    # wait for sync
    page.wait_for_timeout(3500)
    files = drive_files()
    svgs = [f for f in files if f['mimeType'] == 'image/svg+xml']
    assert len(svgs) == 1, svgs
    data = json.loads(svgs[0]['content'].split('<![CDATA[')[1].split(']]>')[0])
    assert len(data['strokes']) == 3, len(data['strokes'])
    assert data['strokes'][0]['pr'] == 1, 'pressure recorded'
    assert data['strokes'][2]['t'] == 'hl'
    print('synced page with', len(data['strokes']), 'strokes; status:', page.inner_text('#editor [data-status]'))
    manifest = [f for f in files if f['name'] == '_notebook.json'][0]
    mf = json.loads(manifest['content'])
    assert any(svgs[0]['id'] in g['pages'] for g in mf['notes'].values()), 'manifest has page id'

    # undo / redo
    page.click('#undo'); page.click('#redo')

    # eraser (whole stroke): erase the red line
    page.click('.tool[data-tool="er"]')
    pen_stroke([P(200, 250), P(200, 270)])
    # lasso the wave and move it
    page.click('.tool[data-tool="la"]')
    loop = [P(115 + 260 * (0.5 + 0.5 * math.cos(a / 20 * math.pi)), 200 + 60 * math.sin(a / 20 * math.pi)) for a in range(41)]
    pen_stroke(loop)
    assert page.locator('[data-delsel]').count() == 1, 'selection made'
    pen_stroke([P(250, 200), P(300, 400)])
    page.wait_for_timeout(200)
    page.screenshot(path='/tmp/shots/3-edited.png')

    # pen side button erases too
    page.click('.tool[data-tool="pen"]')
    page.click('[data-colour="0"]')
    pen_stroke([P(130 + t * 5, 600) for t in range(50)])
    page.wait_for_timeout(3500)
    data = json.loads([f for f in drive_files() if f['mimeType'] == 'image/svg+xml'][0]['content'].split('<![CDATA[')[1].split(']]>')[0])
    print('after edits:', len(data['strokes']), 'strokes', [s['t'] for s in data['strokes']])

    # add a page, draw, navigate back
    page.click('#add-page')
    page.wait_for_timeout(400)
    assert page.inner_text('#page-count') == '2 / 2', page.inner_text('#page-count')
    pen_stroke([P(130 + t * 5, 300) for t in range(30)])
    page.click('#prev')
    page.wait_for_timeout(400)
    assert page.inner_text('#page-count') == '1 / 2'
    page.wait_for_timeout(3500)
    files = drive_files()
    names = sorted(f['name'] for f in files if f['mimeType'] == 'image/svg+xml' and not f['trashed'])
    print('drive pages:', names)
    assert names == ['Note 1 · 1.svg', 'Note 2 · 1.svg'], names
    m = json.loads([f for f in files if f['name'] == '_notebook.json'][0]['content'])
    assert len(m['pages']) == 2 and not any(p.startswith('local-') for g in m['notes'].values() for p in g['pages']), m

    # export menu
    page.click('#share')
    page.screenshot(path='/tmp/shots/4-share-menu.png')
    with page.expect_download() as d:
        page.click('[data-a="pdf"]')
    dl = d.value
    path = dl.path()
    pdf = open(path, 'rb').read()
    assert pdf.startswith(b'%PDF') and b'%%EOF' in pdf
    open('/tmp/shots/page.pdf', 'wb').write(pdf)
    page.click('#share')
    with page.expect_download() as d:
        page.click('[data-a="pdfall"]')
    open('/tmp/shots/notebook.pdf', 'wb').write(open(d.value.path(), 'rb').read())
    # share as image (desktop: clipboard or download)
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
    page.click('#share')
    page.click('[data-a="img"]')
    page.wait_for_timeout(800)
    print('toast:', page.inner_text('#toast'))

    # more menu: wide spacing
    page.click('#ed-more')
    page.click('[data-a="sp"][data-v="narrow"]')
    page.keyboard.press('Escape')

    # back to library
    page.click('#back'); page.wait_for_selector('#pages:not([hidden])'); page.click('#pages-back')
    page.wait_for_selector('.nb')
    page.wait_for_timeout(1500)
    page.reload()
    page.wait_for_selector('.nb')
    page.screenshot(path='/tmp/shots/5-library.png')
    print('library card:', page.inner_text('.nb').replace('\n', ' | '))

    # reopen and check strokes load from Drive in a fresh browser (another device)
    ctx2 = b.new_context(viewport={'width': 800, 'height': 1280}, device_scale_factor=2)
    p2 = ctx2.new_page()
    p2.on('pageerror', lambda e: errors.append('dev2: ' + str(e)))
    p2.goto(URL)
    p2.wait_for_selector('.nb')
    p2.click('[data-open]'); p2.click('[data-page="0"]')
    p2.wait_for_selector('#editor:not([hidden])')
    p2.wait_for_timeout(800)
    p2.screenshot(path='/tmp/shots/6-second-device-portrait.png')

    # conflict: device 2 edits page 1 and syncs; device 1 (stale) edits too
    cdp2 = ctx2.new_cdp_session(p2)
    bx = p2.locator('#page').bounding_box()
    def pen2(pts):
        x, y = pts[0]
        cdp2.send('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': x, 'y': y, 'button': 'left', 'clickCount': 1, 'pointerType': 'pen', 'force': .5})
        for (x, y) in pts[1:]:
            cdp2.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': x, 'y': y, 'button': 'left', 'buttons': 1, 'pointerType': 'pen', 'force': .5})
        cdp2.send('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': x, 'y': y, 'button': 'left', 'clickCount': 1, 'pointerType': 'pen'})
    s2 = bx['width'] / 794
    pen2([(bx['x'] + (130 + t * 5) * s2, bx['y'] + 800 * s2) for t in range(30)])
    page.click('[data-open]'); page.click('[data-page="0"]')
    page.wait_for_selector('#editor:not([hidden])')
    page.wait_for_timeout(600)
    p2.wait_for_timeout(3500)  # device 2 syncs first
    # device 1 has page loaded before device 2's save landed? reload page 1 state is fresh, so force stale by editing quickly
    pen_stroke([P(130 + t * 5, 900) for t in range(30)])
    page.wait_for_timeout(4000)
    files = drive_files()
    names = sorted(f['name'] for f in files if f['mimeType'] == 'image/svg+xml' and not f['trashed'])
    print('after both devices edited:', names)
    page.screenshot(path='/tmp/shots/7-after-conflict.png')

    b.close()

print('errors:', errors)
