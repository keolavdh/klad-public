import json, time
from playwright.sync_api import sync_playwright
exec(open('test/conflict_test.py').read().split('with sync_playwright')[0])
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 800, 'height': 1280}); A = ctx.new_page(); ca = ctx.new_cdp_session(A)
    errs = []; A.on('pageerror', lambda e: errs.append(str(e)))
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Auto'); A.click('dialog button[type=submit]')
    A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(500)
    pen(ca, A, [(150 + t * 4, 300) for t in range(30)]); A.wait_for_timeout(300)
    print('after writing mid-page:', A.inner_text('#page-count'))
    pen(ca, A, [(150 + t * 4, 1050) for t in range(30)]); A.wait_for_timeout(600)
    print('after writing near the bottom:', A.inner_text('#page-count'), '|', A.inner_text('#toast'))
    pen(ca, A, [(150 + t * 4, 1060) for t in range(30)]); A.wait_for_timeout(600)
    print('writing there again:', A.inner_text('#page-count'))
    A.click('#prev') if False else None
    A.click('#next'); A.wait_for_timeout(500)
    print('next page:', A.inner_text('#page-count'), A.inner_text('#page-name'))
    A.wait_for_timeout(3500)
    names = sorted(f['name'] for f in files() if f['mimeType'] == 'image/svg+xml' and not f['trashed'] and f['parents'] and any(x['name'] == 'Auto' and x['id'] == f['parents'][0] for x in files()))
    print('in Drive:', names)
    b.close()
print('errors', errs)
