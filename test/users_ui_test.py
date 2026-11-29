# Two people taking turns in the same browser: each sees only their own notebooks, online and offline.
from playwright.sync_api import sync_playwright
exec(open('test/conflict_test.py').read().split('with sync_playwright')[0])

def as_user(ctx, email):
    ctx.clear_cookies()
    ctx.add_cookies([{'name': 'test_user', 'value': email, 'url': URL}])

names = lambda A: A.eval_on_selector_all('[data-open] .nb-title', 'els => els.map(e => e.textContent)')

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1194, 'height': 834})
    A = ctx.new_page()
    A.on('pageerror', lambda e: errs.append(str(e)))
    A.goto(URL + 'test/connect?user=me@example.com&refresh=rt1')
    A.goto(URL + 'test/connect?user=bob@example.com&refresh=rt-B')

    as_user(ctx, 'me@example.com')
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Alice private'); A.click('dialog button[type=submit]')
    A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(1500)
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.click('#pages-back'); A.wait_for_selector('#library:not([hidden])')
    A.wait_for_timeout(800); print('Alice sees:', names(A))

    as_user(ctx, 'bob@example.com')
    A.reload(); A.wait_for_selector('#library:not([hidden])'); A.wait_for_timeout(500)
    print('Bob sees:', names(A), '| signed in as', A.evaluate("JSON.parse(localStorage.getItem('klad-info')).user"))
    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Bob sketches'); A.click('dialog button[type=submit]')
    A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(1500)
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.click('#pages-back'); A.wait_for_selector('#library:not([hidden])')

    # Bob offline: only his own copies
    A.route('**/api/**', lambda r: r.abort()); A.reload(); A.wait_for_selector('#library:not([hidden])'); A.wait_for_timeout(800)
    print('Bob offline sees:', names(A))
    A.unroute('**/api/**')

    as_user(ctx, 'me@example.com')
    A.reload(); A.wait_for_selector('#library:not([hidden])'); A.wait_for_timeout(500)
    print('Alice again sees:', names(A))
    print('first person on this device keeps the original store:', A.evaluate("localStorage.getItem('klad-db-owner')"))
    print('browser stores:', sorted(d['name'] for d in A.evaluate('indexedDB.databases()')))
    b.close()
print('errors', errs)
