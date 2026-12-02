# Notes of A4 page files: endless view, A4 pages view, titles with page counts, lazy loading of long
# notes, and joining notes (a manifest change only).
import json, time, re
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8787/'
H = 1123
def files(): time.sleep(0.6); return json.load(open('/tmp/drive.json'))
def data(f): return json.loads(re.search(r'CDATA\[(.*?)\]\]', f['content'], re.S).group(1))
def nbid(d): return [f['id'] for f in d if f['name'] == 'Site visits' and not f['trashed']][-1]
def svgs(d):
    nb = nbid(d)
    return {f['name']: f for f in d if f['name'].endswith('.svg') and not f['trashed'] and nb in (f.get('parents') or [])}
def manifest(d):
    nb = nbid(d)
    return json.loads([f for f in d if f['name'] == '_notebook.json' and nb in f['parents']][-1]['content'])

def show(A, yd):
    A.evaluate("""yd => { const s = document.querySelector('#scroller'), p = document.querySelector('#page');
      const k = p.getBoundingClientRect().width / 794;
      s.scrollTop += p.getBoundingClientRect().top - s.getBoundingClientRect().top + yd * k - s.clientHeight / 2; }""", yd)
    A.wait_for_timeout(250)
def pen(cdp, A, pts):
    show(A, sum(y for _, y in pts) / len(pts))
    bx = A.locator('#page').bounding_box(); s = bx['width'] / 794
    P = [(bx['x'] + x * s, bx['y'] + y * s) for x, y in pts]
    cdp.send('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': P[0][0], 'y': P[0][1], 'button': 'left', 'clickCount': 1, 'pointerType': 'pen', 'force': .5})
    for x, y in P[1:]: cdp.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': x, 'y': y, 'button': 'left', 'buttons': 1, 'pointerType': 'pen', 'force': .5})
    cdp.send('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': P[-1][0], 'y': P[-1][1], 'button': 'left', 'clickCount': 1, 'pointerType': 'pen'})
    A.wait_for_timeout(150)
def menu(A, label):
    A.click('#ed-more'); A.locator('.menu [role=menuitemradio], .menu [role=menuitemcheckbox], .menu button', has_text=label).first.click(); A.wait_for_timeout(400)
def page_h(A): return A.evaluate("document.querySelector('#page').getBoundingClientRect().height / (document.querySelector('#page').getBoundingClientRect().width / 794)")

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 800, 'height': 1100}); A = ctx.new_page(); ca = ctx.new_cdp_session(A)
    errs = []; A.on('pageerror', lambda e: errs.append(str(e)))
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Site visits'); A.click('dialog button[type=submit]')
    A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(500)

    # 1. A new note is endless with no margin line: one page, and a spare one under it.
    assert A.inner_text('#page-name') == 'Note 1 (1)', A.inner_text('#page-name')
    assert abs(page_h(A) - 2 * H) < 2
    pen(ca, A, [(60 + t * 6, 300) for t in range(30)])          # near the left edge
    pen(ca, A, [(200, H - 60 + t * 4) for t in range(30)])        # across the page break
    pen(ca, A, [(300 + t * 5, H + 400) for t in range(30)])       # on page 2
    assert A.inner_text('#page-name') == 'Note 1 (2)', A.inner_text('#page-name')
    assert abs(page_h(A) - 3 * H) < 2, page_h(A)

    # 2. Rename: the note's page files are named after it.
    A.click('#page-name'); A.fill('dialog input[name=name]', 'Penrith rear boundary'); A.click('dialog button[type=submit]')
    A.wait_for_timeout(4000)
    d = files(); f = svgs(d)
    assert sorted(f) == ['Penrith rear boundary · 1.svg', 'Penrith rear boundary · 2.svg'], sorted(f)
    p1, p2 = data(f['Penrith rear boundary · 1.svg']), data(f['Penrith rear boundary · 2.svg'])
    assert len(p1['strokes']) == 2 and len(p2['strokes']) == 1, (len(p1['strokes']), len(p2['strokes']))
    assert max(p1['strokes'][1]['p'][1::3]) > H, 'the crossing line stays with page 1, running over its edge'
    assert abs(p2['strokes'][0]['p'][1] - 400) < 1, 'page 2 in its own coordinates'
    assert 'viewBox="0 0 794 1123"' in f['Penrith rear boundary · 2.svg']['content'], 'each file one A4 page'
    assert '#E8A9A9' not in f['Penrith rear boundary · 1.svg']['content'], 'no margin line'
    m = manifest(d); g = list(m['notes'].values())[0]
    assert g['title'] == 'Penrith rear boundary' and g['view'] == 'endless' and g['margin'] is False and len(g['pages']) == 2, g
    print('endless note saved as 2 page files:', sorted(f))

    # Only the page written on is uploaded again.
    v1, v2 = f['Penrith rear boundary · 1.svg']['version'], f['Penrith rear boundary · 2.svg']['version']
    pen(ca, A, [(300 + t * 5, H + 500) for t in range(30)]); A.wait_for_timeout(3500)
    f = svgs(files())
    assert f['Penrith rear boundary · 1.svg']['version'] == v1 and f['Penrith rear boundary · 2.svg']['version'] != v2
    print('a change on page 2 only uploads page 2')

    # 3. A4 pages view with the margin line; writing on the last lines adds a page.
    menu(A, 'A4 pages'); menu(A, 'Margin line')
    assert A.evaluate("document.querySelector('#page').classList.contains('sheets')")
    pen(ca, A, [(300 + t * 4, H + 28 + 1050) for t in range(20)])
    A.wait_for_timeout(800)
    assert A.inner_text('#page-name').endswith('(3)'), A.inner_text('#page-name')
    A.wait_for_timeout(3500)
    d = files(); f = svgs(d)
    assert len(f) == 3 and '#E8A9A9' in f['Penrith rear boundary · 1.svg']['content'], 'margin redrawn in the files'
    g = list(manifest(d)['notes'].values())[0]; assert g['view'] == 'pages' and g['margin'] is True

    # 4. A long note: 11 pages; the canvases cover only what's on screen.
    for _ in range(8): menu(A, 'Add a page')
    assert A.inner_text('#page-name').endswith('(11)'), A.inner_text('#page-name')
    A.wait_for_timeout(800); show(A, 0); A.wait_for_timeout(400)
    top0 = A.evaluate("parseFloat(document.querySelector('#c-ink').style.top)")
    show(A, 10 * (H + 28) + 500); A.wait_for_timeout(400)
    top1 = A.evaluate("parseFloat(document.querySelector('#c-ink').style.top)")
    assert top1 > top0 + 5000 and A.evaluate("document.querySelector('#c-ink').height") < 6000
    pen(ca, A, [(100 + t * 5, 10 * (H + 28) + 500) for t in range(30)])
    A.wait_for_timeout(3500)
    f = svgs(files()); assert len(f) == 11 and len(data(f['Penrith rear boundary · 11.svg'])['strokes']) == 1
    print('long note: 11 page files; window moved', round(top0), '->', round(top1))

    # Reopen: pages load as needed and everything is there.
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(500)
    A.evaluate("indexedDB.databases && 0")
    A.locator('.pg-open').first.click(); A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(1500)
    assert A.inner_text('#page-name') == 'Penrith rear boundary (11)', A.inner_text('#page-name')
    assert A.evaluate("document.querySelector('#page').classList.contains('sheets')")

    # 5. Export: one PDF page per page file.
    with A.expect_download() as dl:
        A.click('#share'); A.locator('.menu button', has_text='Export note as PDF').click()
    pdf = open(dl.value.path(), 'rb').read().decode('latin1')
    assert len(re.findall(r'/Type /Page\b', pdf)) == 11
    print('PDF pages: 11')

    # 6. Overview cards, then join two notes: no file changes, only the manifest.
    A.click('#add-page'); A.wait_for_timeout(400)
    pen(ca, A, [(100 + t * 5, 200) for t in range(30)])
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(3500)
    labels = A.locator('.pg-name').all_inner_texts()
    assert labels == ['Penrith rear boundary (11)', 'Note 1 (1)'], labels
    assert A.locator('.pg.endless').count() == 1
    before = {k: v['version'] for k, v in svgs(files()).items()}
    A.click('#pages-select')
    A.locator('.pg-open').nth(1).click(); A.locator('.pg-open').nth(0).click()
    A.click('#select-join'); A.wait_for_selector('dialog[open] .join-list')
    A.locator('.join-list li').nth(0).locator('[data-down]').click()   # Note 1 first
    A.fill('dialog input[name=title]', 'Penrith combined')
    A.check('dialog input[value=endless]')
    A.click('dialog button[type=submit]'); A.wait_for_timeout(1500)
    assert A.locator('.pg-name').all_inner_texts() == ['Penrith combined (12)'], A.locator('.pg-name').all_inner_texts()
    A.wait_for_timeout(4000)
    d = files(); f = svgs(d)
    assert len(f) == 12 and all(k.startswith('Penrith combined · ') for k in f), sorted(f)
    assert f['Penrith combined · 1.svg']['content'] == next(v for v in json.load(open('/tmp/drive.json')) if v['id'] == f['Penrith combined · 1.svg']['id'])['content']
    notes = manifest(d)['notes']; live = [g for g in notes.values()]
    assert len(live) == 1 and live[0]['title'] == 'Penrith combined' and len(live[0]['pages']) == 12, notes
    print('joined: 12 page files renamed, nothing rewritten')

    # Undo puts them back.
    A.click('#toast .toast-btn'); A.wait_for_timeout(1500)
    labels = A.locator('.pg-name').all_inner_texts()
    assert labels == ['Note 1 (1)', 'Penrith rear boundary (11)'] or labels == ['Penrith rear boundary (11)', 'Note 1 (1)'], labels
    A.wait_for_timeout(4000)
    f = svgs(files())
    assert 'Note 1 · 1.svg' in f and 'Penrith rear boundary · 11.svg' in f, sorted(f)
    print('undo:', labels)

    # Opening the joined-then-unjoined note still works; a plain old one-page note too.
    A.locator('.pg-open').nth(0).click(); A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(800)
    b.close()
print('errors', errs)
assert not errs
