# Palm rejection on tablets: a hand resting on the screen mustn't scroll the note or draw.
import json, time
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8787/'

def touch(cdp, A, x, y, dx=0, dy=-300, r=8, hold=0, pen_at=None):
    pt = lambda a, b: [{'x': a, 'y': b, 'id': 1, 'radiusX': r, 'radiusY': r}]
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pt(x, y)})
    if hold: A.wait_for_timeout(hold)
    for t in range(1, 11):
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': pt(x + dx * t / 10, y + dy * t / 10)}); A.wait_for_timeout(16)
    if pen_at: pen(cdp, A, pen_at)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); A.wait_for_timeout(150)

def pen(cdp, A, pts, hover_only=False):
    kind = 'mouseMoved' if hover_only else 'mousePressed'
    if hover_only:
        for x, y in pts: cdp.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': x, 'y': y, 'pointerType': 'pen', 'buttons': 0})
        return
    cdp.send('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': pts[0][0], 'y': pts[0][1], 'button': 'left', 'clickCount': 1, 'pointerType': 'pen', 'force': .5})
    for x, y in pts[1:]: cdp.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': x, 'y': y, 'button': 'left', 'buttons': 1, 'pointerType': 'pen', 'force': .5})
    cdp.send('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': pts[-1][0], 'y': pts[-1][1], 'button': 'left', 'clickCount': 1, 'pointerType': 'pen'})

top = lambda A: A.evaluate('document.querySelector("#scroller").scrollTop')
strokes = lambda A: A.evaluate('S.strokes.length') if False else A.locator('#undo').is_enabled()

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 800, 'height': 1000}, has_touch=True)
    A = ctx.new_page(); ca = ctx.new_cdp_session(A)
    errs = []; A.on('pageerror', lambda e: errs.append(str(e)))
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Palm'); A.click('dialog button[type=submit]')
    A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(600)

    # A finger scrolls (no pen used yet).
    t0 = top(A); touch(ca, A, 400, 800); A.wait_for_timeout(100)
    assert top(A) > t0 + 100, ('finger scrolls', t0, top(A))
    A.evaluate('document.querySelector("#scroller").scrollTop = 0'); A.wait_for_timeout(100)

    # The pen hovering just above the screen: a palm landing now does nothing.
    pen(ca, A, [(300 + i, 400) for i in range(5)], hover_only=True)
    t0 = top(A); touch(ca, A, 400, 800, r=8)
    assert top(A) == t0, ('ignored while the pen hovers', t0, top(A))
    print('palm ignored while the pen hovers')

    # Write; then after a pause, a palm-sized contact still does nothing, but a fingertip scrolls.
    pen(ca, A, [(150 + i * 5, 300) for i in range(30)])
    A.wait_for_timeout(1300)
    t0 = top(A); touch(ca, A, 400, 800, r=45)
    assert top(A) == t0, ('palm-sized contact ignored', t0, top(A))
    touch(ca, A, 400, 800, r=8); A.wait_for_timeout(100)
    assert top(A) > t0 + 100, ('fingertip still scrolls', t0, top(A))
    print('palm-sized contact ignored; fingertip scrolls')
    A.evaluate('document.querySelector("#scroller").scrollTop = 0'); A.wait_for_timeout(1300)

    # The side of the hand lands a moment before the pen: its scrolling is undone.
    t0 = top(A)
    touch(ca, A, 600, 800, dy=-120, r=8, pen_at=[(200 + i * 5, 350) for i in range(20)])
    assert abs(top(A) - t0) < 2, ('scroll put back when the pen came down', t0, top(A))
    print('scroll from the hand undone when the pen lands')

    # Scroll with two fingers: one finger does nothing.
    A.wait_for_timeout(1300)
    A.click('#ed-more'); A.locator('.menu [role=menuitemcheckbox]', has_text='Scroll with two fingers').click(); A.keyboard.press('Escape')
    A.wait_for_timeout(300)
    t0 = top(A); touch(ca, A, 400, 800, r=8)
    assert top(A) == t0, 'one finger does nothing'
    print('two-finger mode: one finger ignored')
    b.close()
print('errors', errs)
assert not errs
