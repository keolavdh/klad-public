# Writing many strokes in a row must never produce conflict copies (Drive's version number drifts by itself).
import json, time
from playwright.sync_api import sync_playwright
exec(open('test/conflict_test.py').read().split('with sync_playwright')[0])
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1194, 'height': 834}); A = ctx.new_page(); ca = ctx.new_cdp_session(A)
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Repeat'); A.click('dialog button[type=submit]')
    A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(500)
    for i in range(8):
        pen(ca, A, [(150 + t * 4, 160 + i * 26) for t in range(30)])
        A.wait_for_timeout(3000)  # let each one sync before the next
    A.wait_for_timeout(2000)
    names = sorted(f['name'] for f in files() if f['mimeType'] == 'image/svg+xml' and not f['trashed'])
    print('pages in Drive:', names, '| page count:', A.inner_text('#page-count'), '| toast:', A.inner_text('#toast') if A.is_visible('#toast') else '-')
    assert not any('conflict' in n for n in names), names
    b.close()
print('ok')
