# Import Samsung Notes files through the app's menu and check the result.
import json, time, glob
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8787/'
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1194, 'height': 834}, device_scale_factor=2, service_workers='block')
    A = ctx.new_page(); errs = []; A.on('pageerror', lambda e: errs.append(str(e)))
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    A.click('#lib-more')
    with A.expect_file_chooser() as fc:
        A.click('[data-a="samsung"]')
    fc.value.set_files(sorted(glob.glob('/tmp/samples/*.sdocx')) + ['/tmp/samples/random.txt'])
    A.wait_for_selector('dialog[open]', timeout=60000)
    print('summary:', A.inner_text('dialog').replace('\n', ' | '))
    A.screenshot(path='/tmp/import-summary.png')
    A.click('dialog button[type=submit]')
    A.click('.nb-open >> text=Lecture notes'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(1200)
    A.click('[data-page="0"]'); A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(1200)
    A.screenshot(path='/tmp/import-page.png')
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.click('#pages-back')
    A.click('.nb-open >> text=Highlighter test'); A.wait_for_selector('#pages:not([hidden])'); A.click('[data-page="0"]'); A.wait_for_timeout(1200)
    A.screenshot(path='/tmp/import-hl.png')
    files = json.load(open('/tmp/drive.json'))
    svg = [f for f in files if f['mimeType'] == 'image/svg+xml']
    print('pages saved to Drive:', len(svg), [len(json.loads(f['content'].split('<![CDATA[')[1].split(']]>')[0])['strokes']) for f in svg])
    b.close()
print('errors', errs)
