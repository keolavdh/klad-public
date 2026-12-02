# Covers (colour, title, dates, thickness), new-notebook colour picker, recolouring a notebook,
# post-it custom colour, pen custom colour, lasso recolour to a custom colour.
import json, math
from playwright.sync_api import sync_playwright
exec(open('test/conflict_test.py').read().split('with sync_playwright')[0])

SEED = """async ([name, spine, n]) => {
  const j = (u, o) => fetch(u, o).then(r => r.json());
  const nb = await j('/api/notebooks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, spine }) });
  const ids = [];
  for (let i = 0; i < n; i++) ids.push((await j(`/api/notebooks/${nb.id}/pages?name=Page%20${i + 1}.svg`, { method: 'POST', body: '<svg/>' })).id);
  await fetch(`/api/notebooks/${nb.id}/manifest`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ manifest: { v: 1, lineSpacing: 'narrow', pages: ids } }) });
}"""

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1194, 'height': 834}, device_scale_factor=2, has_touch=True)
    A = ctx.new_page(); ca = ctx.new_cdp_session(A)
    A.on('pageerror', lambda e: errs.append(str(e))); A.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    for args in [['Meeting notes', '#2E64B0', 60], ['Site visits', '#DD7A0C', 12], ['Shopping', '#D9C9A8', 1], ['Uni – Week notes with a long title', '#34394F', 30]]:
        A.evaluate(SEED, args)
    A.reload(); A.wait_for_selector('#library:not([hidden])'); A.wait_for_timeout(500)
    print('covers:', A.eval_on_selector_all('[data-open] .nb-block', 'els => els.map(e => [e.querySelector(".nb-title").textContent, e.dataset.layers, e.querySelector(".nb-dates").innerText.replace("\\n", " | ")])'))
    print('title colour on Sand cover:', A.eval_on_selector('[aria-label^="Shopping"] .nb-cover', 'e => getComputedStyle(e).color'))

    # New notebook: custom colour via hex
    A.click('#new-nb'); A.fill('dialog input[name=name]', 'Garden plan')
    print('preview title follows name:', A.inner_text('dialog .cover-preview .nb-title'))
    A.click('dialog [data-cp-any]'); A.fill('dialog .cp-hex', '#6B4E9B'); A.press('dialog .cp-hex', 'Enter')
    print('preview colour:', A.eval_on_selector('dialog .cover-preview .nb-cover', 'e => e.style.getPropertyValue("--c")'))
    A.screenshot(path='/tmp/newnb.png')
    A.click('dialog button[type=submit]'); A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(300)

    # pen: custom colour from the rainbow swatch, drawn with
    A.click('.tool[data-tool=pen]'); A.click('#options [data-colour-any]'); A.wait_for_selector('#menu:not([hidden]) .cp-sv')
    A.screenshot(path='/tmp/pen-picker.png')
    sv = A.locator('#menu .cp-sv').bounding_box(); A.mouse.click(sv['x'] + sv['width'] * .9, sv['y'] + sv['height'] * .3)
    print('custom pen colour:', A.evaluate("JSON.parse(localStorage.getItem('klad-settings') || '{}').penColour"), '| menu closed:', A.locator('#menu[hidden]').count() == 1)
    pen(ca, A, [(130 + t * 5, 200 + 8 * math.sin(t / 3)) for t in range(50)])
    # lasso it and recolour to a custom hex
    A.click('.tool[data-tool=la]'); pen(ca, A, [(110, 170), (420, 170), (420, 230), (110, 230), (110, 170)]); A.wait_for_timeout(200)
    A.click('#options [data-recolour-any]'); A.fill('#menu .cp-hex', '#0A7D6B'); A.press('#menu .cp-hex', 'Enter'); A.wait_for_timeout(300)
    A.click('.tool[data-tool=pen]'); A.wait_for_timeout(3000)
    d = files(); pg = [f for f in d if f['name'] == 'Note 1 · 1.svg' and 'klad-data' in f['content']]
    strokes = [json.loads(f['content'].split('<![CDATA[')[1].split(']]>')[0])['strokes'] for f in pg]
    print('stroke colours in Drive:', [s['c'] for st in strokes for s in st])

    # recolour a notebook afterwards
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.click('#pages-back'); A.wait_for_selector('#library:not([hidden])')
    A.locator('[data-more][data-name="Site visits"]').click(); A.click('#menu [data-a=cover]')
    A.click('dialog [data-cp][aria-label="Teal"]'); A.click('dialog button[type=submit]'); A.wait_for_timeout(800)
    print('Site visits now:', A.eval_on_selector('[aria-label^="Site visits"] .nb-cover', 'e => e.style.getPropertyValue("--c")'))
    folder = [f for f in files() if f['name'] == 'Site visits'][0]
    print('Drive cover:', folder['appProperties'].get('spine'))
    A.screenshot(path='/tmp/library-covers.png')

    # post-it custom colour (dark: ink turns light)
    A.click('[data-board]'); A.wait_for_selector('#pages:not([hidden])'); A.click('#pages-add'); A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(400)
    A.click('#options [data-colour="1"]')  # black ink
    pen(ca, A, [(160 + t * 5, 200 + 8 * math.sin(t / 3)) for t in range(50)])
    A.click('#ed-more'); A.click('#menu [data-cp-any]'); A.fill('#menu .cp-hex', '#203A5C'); A.press('#menu .cp-hex', 'Enter'); A.wait_for_timeout(300)
    A.keyboard.press('Escape'); A.wait_for_timeout(200)
    A.screenshot(path='/tmp/dark-note.png')
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(3500)
    note = [f for f in files() if f['name'].startswith('Note 1')][0]
    print('note colour in Drive:', json.loads(note['content'].split('<![CDATA[')[1].split(']]>')[0]).get('note'), '| SVG ink light:', '#E6E9EF' in note['content'])
    A.locator('.pg [data-pgmore]').first.click(); A.wait_for_selector('#menu:not([hidden])')
    print('recent shows custom:', A.eval_on_selector_all('#menu .cp-recent [data-cp]', 'els => els.map(e => e.dataset.cp)'))
    A.screenshot(path='/tmp/note-menu.png')
    # phone library
    A.keyboard.press('Escape'); A.click('#pages-back'); A.set_viewport_size({'width': 390, 'height': 844}); A.wait_for_timeout(500)
    A.screenshot(path='/tmp/library-phone.png')
    b.close()
print('errors', errs)
