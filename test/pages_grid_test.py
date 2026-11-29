# Opening a notebook shows a grid of page thumbnails; tapping one opens it; back returns to the grid.
import json, time, math
from playwright.sync_api import sync_playwright
exec(open('test/conflict_test.py').read().split('with sync_playwright')[0])
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1194, 'height': 834}, device_scale_factor=2); A = ctx.new_page(); ca = ctx.new_cdp_session(A)
    errs = []; A.on('pageerror', lambda e: errs.append(str(e)))
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Grid'); A.click('dialog button[type=submit]')
    A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(500)
    for k in range(3):
        if k: A.click('#add-page'); A.wait_for_timeout(400)
        for j in range(4 + k * 2):
            pen(ca, A, [(130 + t * 5, 140 + j * 26 + 8 * math.sin(t / 3)) for t in range(60 - j * 5)])
    A.wait_for_timeout(300)
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(1500)
    print('grid shows', A.locator('.pg').count(), 'pages:', A.locator('.pg-name').all_inner_texts())
    A.screenshot(path='/tmp/grid.png')
    A.click('[data-page="1"]'); A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(600)
    print('opened:', A.inner_text('#page-name'), A.inner_text('#page-count'))
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])')
    A.wait_for_timeout(4000)
    A.reload(); A.wait_for_selector('#pages:not([hidden])', timeout=10000); A.wait_for_timeout(1500)
    print('after reload, opens on grid with', A.locator('.pg').count(), 'pages')
    A.click('#pages-back'); A.wait_for_selector('#library:not([hidden])'); A.click('.nb-open >> text=Grid'); A.wait_for_selector('#pages:not([hidden])')
    print('library -> grid ok')
    b.close()
print('errors', errs)
