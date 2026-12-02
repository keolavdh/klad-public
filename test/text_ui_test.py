# Typed text: Text tool, typing, Inter by default, another Google Font, edit, move, restyle,
# erasers leave it alone, lasso recolour, undo, Drive SVG, reload, PDF (shapes + searchable), touch tap.
import json, time, math, subprocess
from playwright.sync_api import sync_playwright
exec(open('test/conflict_test.py').read().split('with sync_playwright')[0])

def tap(cdp, A, x, y): pen(cdp, A, [(x, y)])
def page_xy(A, x, y):
    bx = A.locator('#page').bounding_box(); s = bx['width'] / 794
    return bx['x'] + x * s, bx['y'] + y * s

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1194, 'height': 834}, device_scale_factor=2, has_touch=True, accept_downloads=True)
    A = ctx.new_page(); ca = ctx.new_cdp_session(A)
    A.on('pageerror', lambda e: errs.append(str(e))); A.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Typing'); A.click('dialog button[type=submit]')
    A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(400)
    pen(ca, A, [(130 + t * 5, 150 + 8 * math.sin(t / 3)) for t in range(40)])  # some ink first

    A.click('.tool[data-tool=tx]')
    print('options:', A.inner_text('#options').replace('\n', ' | '))
    tap(ca, A, 120, 260)
    A.wait_for_selector('#text-edit'); A.wait_for_timeout(300)
    print('typing box focused:', A.evaluate('document.activeElement.id'))
    A.keyboard.type('Meeting with Sam on Tuesday about the quarterly budget review and next steps.')
    A.keyboard.press('Enter'); A.keyboard.type('Café – “quotes” and (brackets)')
    A.wait_for_timeout(500)
    print('Inter loaded:', A.evaluate("document.fonts.check('16px Inter')"), '| box font:', A.eval_on_selector('#text-edit', 'e => e.style.fontFamily'))
    A.screenshot(path='/tmp/text-editing.png')
    # tap elsewhere finishes
    tap(ca, A, 600, 900); A.wait_for_timeout(300)
    print('box closed:', A.locator('#text-edit').count() == 0)
    A.screenshot(path='/tmp/text-done.png')

    # tap the text to edit it, add a word
    tap(ca, A, 150, 268); A.wait_for_selector('#text-edit')
    print('editing existing:', A.eval_on_selector('#text-edit', 'e => e.value.split("\\n")[0].slice(0, 20)'))
    A.keyboard.press('Control+End'); A.keyboard.type(' Done.'); A.keyboard.press('Escape'); A.wait_for_timeout(300)

    # drag it down with the pen
    pen(ca, A, [(150, 268)] + [(150 + t * 2, 268 + t * 8) for t in range(1, 21)])
    A.wait_for_timeout(300)

    # another font: an unknown one, then Lora; large and red
    A.click('[data-font]'); A.click('#menu [data-a=other]'); A.fill('dialog input[name=name]', 'Not A Font'); A.click('dialog button[type=submit]')
    A.wait_for_timeout(1200); print('bad font toast:', A.inner_text('#toast'))
    A.click('[data-font]'); A.click('#menu [data-a=other]'); A.fill('dialog input[name=name]', 'Lora'); A.click('dialog button[type=submit]')
    A.wait_for_timeout(1500)
    A.click('[data-txsize="2"]'); A.click('#options [data-colour="3"]')
    print('font button:', A.inner_text('[data-font]'))
    A.screenshot(path='/tmp/before-big.png'); print('act state:', A.evaluate('document.activeElement.id'), A.locator('#menu:not([hidden])').count(), A.locator('dialog[open]').count())
    tap(ca, A, 140, 215); A.wait_for_selector('#text-edit'); A.keyboard.type('Big red heading'); tap(ca, A, 700, 520); A.wait_for_timeout(300)

    # finger tap with the text tool opens the box too
    A.wait_for_timeout(900)  # palm rejection ignores fingers just after the pen
    x, y = page_xy(A, 140, 330)
    ca.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': 1}]})
    ca.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); A.wait_for_timeout(400)
    print('finger tap opens box:', A.locator('#text-edit').count() == 1)
    A.keyboard.type('Typed after a finger tap'); A.keyboard.press('Escape'); A.wait_for_timeout(300)

    # erasers leave text alone
    A.click('.tool[data-tool=er]')
    pen(ca, A, [(100 + t * 10, 430 + (t % 2) * 20) for t in range(60)])
    # lasso the big heading and recolour it green
    A.click('.tool[data-tool=la]')
    pen(ca, A, [(110, 185), (620, 185), (620, 245), (110, 245), (110, 185)])
    A.wait_for_timeout(200); A.click('#options [data-recolour="4"]'); A.wait_for_timeout(300)
    A.click('.tool[data-tool=pen]')
    A.wait_for_timeout(3500)
    A.screenshot(path='/tmp/text-page.png')

    d = files()
    page = [f for f in d if f['name'] == 'Note 1 · 1.svg'][0]
    data = json.loads(page['content'].split('<![CDATA[')[1].split(']]>')[0])
    texts = [s for s in data['strokes'] if s['t'] == 'text']
    print('in Drive:', [(t['f'], t['s'], t['c'], t['text'][:28], round(t['y'])) for t in texts])
    print('SVG has <text> + font import:', page['content'].count('<text'), 'Lora' in page['content'] and 'fonts.googleapis.com' in page['content'])

    # undo the green recolour, redo
    A.click('#undo'); A.wait_for_timeout(200); A.click('#redo')

    # PDF of the page
    A.click('#share')
    with A.expect_download() as dl: A.click('#menu [data-a=pdf]')
    pdf = dl.value.path()
    txt = subprocess.run(['pdftotext', '-layout', pdf, '-'], capture_output=True, text=True).stdout
    print('PDF text (searchable):', [l.strip() for l in txt.splitlines() if l.strip()][:6])
    subprocess.run(['pdftoppm', '-png', '-r', '60', '-singlefile', pdf, '/tmp/text-pdf'])

    # reload: text is back, in its fonts
    A.reload(); A.wait_for_selector('#editor:not([hidden]), #pages:not([hidden])')
    if A.locator('#pages:not([hidden])').count(): A.click('[data-page="0"]'); A.wait_for_selector('#editor:not([hidden])')
    A.wait_for_timeout(1500)
    A.screenshot(path='/tmp/text-reload.png')
    print('after reload Lora loaded:', A.evaluate("document.fonts.check('16px Lora')"))
    b.close()
print('errors', errs)
