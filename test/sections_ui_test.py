# Sections: create one, drag pages into it (mouse and long-press touch), reorder, check Drive folders,
# reload, move via menu, delete keeping pages.
import json, time, math
from playwright.sync_api import sync_playwright
exec(open('test/conflict_test.py').read().split('with sync_playwright')[0])

def drive_state():
    time.sleep(0.6)
    return {f['id']: f for f in json.load(open('/tmp/drive.json'))}

def centre(loc):
    b = loc.bounding_box(); return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2

def mouse_drag(A, src, x, y):
    sx, sy = centre(src)
    A.mouse.move(sx, sy); A.mouse.down()
    for t in range(1, 16): A.mouse.move(sx + (x - sx) * t / 15, sy + (y - sy) * t / 15); A.wait_for_timeout(16)
    A.wait_for_timeout(100); A.mouse.up(); A.wait_for_timeout(500)

def touch_drag(cdp, A, src, x, y):
    sx, sy = centre(src)
    pt = lambda a, b: [{'x': a, 'y': b, 'id': 1}]
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pt(sx, sy)})
    A.wait_for_timeout(500)  # hold
    for t in range(1, 16):
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': pt(sx + (x - sx) * t / 15, sy + (y - sy) * t / 15)}); A.wait_for_timeout(16)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); A.wait_for_timeout(500)

names = lambda A: A.locator('#pg-grid > .pg .pg-name').all_inner_texts()
secnames = lambda A, i=0: A.locator('.sec').nth(i).locator('.pg-name').all_inner_texts()

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1194, 'height': 834}, device_scale_factor=2, has_touch=True)
    A = ctx.new_page(); ca = ctx.new_cdp_session(A)
    errs = []; A.on('pageerror', lambda e: errs.append(str(e))); A.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Uni'); A.click('dialog button[type=submit]')
    A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(400)
    for k in range(4):
        if k: A.click('#add-page'); A.wait_for_timeout(300)
        for j in range(k + 1):
            pen(ca, A, [(130 + t * 5, 140 + j * 26 + 8 * math.sin(t / 3)) for t in range(50)])
    A.wait_for_timeout(300); A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(3500)
    print('start:', names(A))

    # New section
    A.click('#pages-add'); A.click('#menu [data-a=section]'); A.fill('dialog input[name=name]', 'Week 1'); A.click('dialog button[type=submit]')
    A.wait_for_selector('.sec'); A.wait_for_timeout(300)
    print('section made, empty hint shown:', A.locator('.sec-list:empty').count() == 1)

    # Mouse: drag Page 2 into the section's empty area
    tx, ty = centre(A.locator('.sec-list'))
    mouse_drag(A, A.locator('.pg', has_text='Page 2').first, tx, ty)
    print('after mouse drag  top:', names(A), ' section:', secnames(A))

    # Touch: long-press Page 4 and drop it on the section heading
    hx, hy = centre(A.locator('.sec-head'))
    touch_drag(ca, A, A.locator('.pg', has_text='Page 4').first, hx, hy)
    print('after touch drag  top:', names(A), ' section:', secnames(A))

    # Quick touch swipe must scroll, not drag
    before = names(A)
    sx, sy = centre(A.locator('#pg-grid > .pg').first)
    ca.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': sx, 'y': sy, 'id': 1}]})
    for t in range(1, 8): ca.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': sx, 'y': sy - t * 20, 'id': 1}]}); A.wait_for_timeout(16)
    ca.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); A.wait_for_timeout(500)
    print('swipe did not reorder:', names(A) == before, A.locator('#editor:not([hidden])').count() == 0)

    # Reorder inside the section: Page 4 before Page 2
    p2 = A.locator('.sec .pg', has_text='Page 2').first.bounding_box()
    mouse_drag(A, A.locator('.sec .pg', has_text='Page 4').first, p2['x'] + 10, p2['y'] + p2['height'] / 2)
    print('section order:', secnames(A))

    # Move the section to the top
    first = A.locator('#pg-grid > .pg').first.bounding_box()
    mouse_drag(A, A.locator('.sec-head .sec-name'), first['x'] + 10, first['y'] + 10)
    order = A.eval_on_selector('#pg-grid', 'g => [...g.children].map(c => c.classList.contains("sec") ? "[" + c.querySelector(".sec-name").textContent + "]" : c.querySelector(".pg-name").textContent)')
    print('top-level order:', order)
    A.screenshot(path='/tmp/sections.png')

    # Drive: folder and file parents
    A.wait_for_timeout(4000)
    d = drive_state()
    sec = [f for f in d.values() if f['name'] == 'Week 1'][0]
    inside = sorted(f['name'] for f in d.values() if sec['id'] in f['parents'] and not f['trashed'])
    print('Drive section folder holds:', inside)
    nbf = [f for f in d.values() if f['name'] == 'Uni'][0]
    man = json.loads([f for f in d.values() if f['name'] == '_notebook.json' and nbf['id'] in f['parents']][0]['content'])
    pid = {f['id']: f['name'] for f in d.values()}
    print('manifest items:', [pid.get(i) for i in man['items']], 'section:', [pid.get(i) for i in man['sections'][sec['id']]])

    # Open a page from the section: label shows the section
    A.locator('.sec .pg-open').first.click(); A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(500)
    print('editor label:', A.inner_text('#page-name'), A.inner_text('#page-count'))
    # new page from inside a section stays in it
    A.click('#add-page'); A.wait_for_timeout(400)
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(2500)
    print('after adding in section:', secnames(A))

    # Reload: same structure
    A.reload(); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(1500)
    print('after reload  top:', names(A), ' section:', secnames(A))

    # Collapse
    A.click('.sec-head .sec-name'); A.wait_for_timeout(200)
    print('collapsed:', A.locator('.sec.shut').count() == 1)
    A.click('.sec-head .sec-name'); A.wait_for_timeout(300)

    # Menu: move Page 1 into the section
    A.locator('#pg-grid > .pg', has_text='Page 1').locator('[data-pgmore]').click()
    A.click('#menu >> text=Move to Week 1'); A.wait_for_timeout(400)
    print('after menu move  top:', names(A), ' section:', secnames(A))

    # Delete the section, keeping pages
    A.click('[data-secmore]'); A.click('#menu [data-a=del]'); A.click('dialog button[type=submit]'); A.wait_for_timeout(1500)
    print('after delete-keep  top:', names(A), 'sections:', A.locator('.sec').count())
    A.wait_for_timeout(4000)
    d = drive_state()
    print('section folder trashed:', d[sec['id']]['trashed'], '| pages back in notebook:',
          sorted(f['name'] for f in d.values() if nbf['id'] in f['parents'] and f['name'].endswith('.svg') and not f['trashed']))
    b.close()
print('errors', errs)
