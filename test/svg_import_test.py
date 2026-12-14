# Importing Klad pages (.svg): the handwriting font template, a two-page note, and a file that isn't Klad's.
import json, time, re
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8787/'
D = '/tmp/svgimp/'
def drive(): time.sleep(0.6); return json.load(open('/tmp/drive.json'))

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1194, 'height': 834}, service_workers='block')
    A = ctx.new_page(); errs = []; A.on('pageerror', lambda e: errs.append(str(e)))
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    A.click('#lib-more')
    assert 'Klad pages (.svg)' in A.inner_text('.menu [data-a=samsung]')
    with A.expect_file_chooser() as fc: A.click('[data-a="samsung"]')
    # Tablets and cloud pickers can hand over a file without its .svg ending or a type.
    nameless = {'name': 'Two pages', 'mimeType': '', 'buffer': open(D + 'Two pages.svg', 'rb').read()}
    buf = lambda n: {'name': n, 'mimeType': 'image/svg+xml', 'buffer': open(D + n, 'rb').read()}
    fc.value.set_files([buf('Handwriting font template.svg'), nameless, buf('plain.svg')])
    A.wait_for_selector('dialog[open] .imp-opts', timeout=30000)
    print('ask:', A.inner_text('dialog[open] h2'), A.locator('.imp-files li').all_inner_texts())
    assert A.input_value('dialog[open] input[name=name]') == 'Imported notes'
    A.fill('dialog[open] input[name=name]', 'Fonts'); A.click('dialog[open] button[type=submit]')
    A.wait_for_selector('dialog[open] >> text=Imported into Fonts', timeout=30000)
    summary = A.inner_text('dialog[open]')
    print('summary:', summary.replace('\n', ' | '))
    assert 'plain.svg' in summary and 'isn’t a Klad page' in summary
    A.click('dialog[open] button[type=submit]')
    labels = A.locator('.pg-name').all_inner_texts()
    print('notes:', labels)
    assert labels == ['Handwriting font template (1)', 'Two pages (2)'], labels
    # The template opens with its grid and labels, margin off, ready to write on.
    A.locator('.pg-open').first.click(); A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(1500)
    assert A.inner_text('#page-name') == 'Handwriting font template (1)'
    A.screenshot(path='/tmp/shots/template-in-klad.png')
    A.click('#back'); A.wait_for_timeout(3500)
    d = drive()
    nb = [f for f in d if f['name'] == 'Fonts' and not f['trashed']][0]['id']
    m = json.loads([f for f in d if f['name'] == '_notebook.json' and nb in f['parents']][-1]['content'])
    t = [g for g in m['notes'].values() if g['title'] == 'Handwriting font template'][0]
    assert t['view'] == 'pages' and t['margin'] is False
    pf = [f for f in d if f['id'] == t['pages'][0]][0]
    data = json.loads(re.search(r'CDATA\[(.*?)\]\]', pf['content'], re.S).group(1))
    assert len(data['strokes']) == 151 and sum(1 for s in data['strokes'] if s['t'] == 'text') == 102
    two = [g for g in m['notes'].values() if g['title'] == 'Two pages'][0]
    p2 = [f for f in d if f['id'] == two['pages'][1]][0]
    d2 = json.loads(re.search(r'CDATA\[(.*?)\]\]', p2['content'], re.S).group(1))
    assert len(d2['strokes']) == 1 and abs(d2['strokes'][0]['p'][1] - 300) < 1, 'second page moved to its own page'
    b.close()
print('errors', errs)
assert not errs
