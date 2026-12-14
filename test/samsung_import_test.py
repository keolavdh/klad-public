# Import Samsung Notes files: choose where they go (a new notebook, one you have and a section in it,
# or a new notebook for each), and import straight into a notebook from its Add menu.
import json, time, glob, re
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8787/'
SAMPLES = sorted(glob.glob('/tmp/samples/*.sdocx'))
def drive(): time.sleep(0.6); return json.load(open('/tmp/drive.json'))
def folder(d, name): return [f for f in d if f['name'] == name and f['mimeType'].endswith('folder') and not f['trashed']]
def manifest(d, nb): return json.loads([f for f in d if f['name'] == '_notebook.json' and nb in f['parents']][-1]['content'])
def strokes(f): return len(json.loads(f['content'].split('<![CDATA[')[1].split(']]>')[0])['strokes'])

def pick(A, files, opener):
    with A.expect_file_chooser() as fc: opener()
    fc.value.set_files(files)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1194, 'height': 834}, device_scale_factor=2, service_workers='block')
    A = ctx.new_page(); errs = []; A.on('pageerror', lambda e: errs.append(str(e)))
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')

    # 1. Into a new notebook (the default), with a file that isn't a Samsung note.
    A.click('#lib-more')
    pick(A, SAMPLES + ['/tmp/samples/random.txt'], lambda: A.click('[data-a="samsung"]'))
    A.wait_for_selector('dialog[open] .imp-opts', timeout=60000)
    print('ask:', A.inner_text('dialog[open] h2'), '|', A.locator('.imp-files li').all_inner_texts())
    assert A.locator('dialog[open] input[value=new]').is_checked()
    assert A.locator('dialog[open] input[value=existing]').is_disabled(), 'no notebooks yet'
    A.screenshot(path='/tmp/shots/import-ask.png')
    A.fill('dialog[open] input[name=name]', 'From my Galaxy')
    A.click('dialog[open] button[type=submit]')
    A.wait_for_selector('dialog[open] >> text=Imported into From my Galaxy', timeout=60000)
    print('summary:', A.inner_text('dialog[open]').replace('\n', ' | '))
    assert 'random.txt' in A.inner_text('dialog[open]')
    A.click('dialog[open] button[type=submit]')
    assert A.is_visible('#pages:not([hidden])') and A.inner_text('#pages-name') == 'From my Galaxy'
    labels = A.locator('.pg-name').all_inner_texts()
    print('notes:', labels)
    assert len(labels) == len(SAMPLES)
    A.wait_for_timeout(3500)
    d = drive(); nb = folder(d, 'From my Galaxy'); assert len(nb) == 1
    m = manifest(d, nb[0]['id'])
    assert len(m['notes']) == len(SAMPLES) and all(g['view'] == 'endless' for g in m['notes'].values())

    # 2. From the notebook's Add menu: straight in, titles already there get a number.
    A.click('#pages-add'); pick(A, SAMPLES[:1], lambda: A.click('#menu [data-a=samsung]'))
    A.wait_for_selector('dialog[open] >> text=Imported into From my Galaxy', timeout=60000)
    A.click('dialog[open] button[type=submit]'); A.wait_for_timeout(800)
    labels = A.locator('.pg-name').all_inner_texts()
    print('after importing again:', labels)
    assert len(labels) == len(SAMPLES) + 1 and re.search(r' 2 \(\d+\)$', labels[-1]), labels

    # 3. Into a section of a notebook you have.
    A.click('#pages-add'); A.click('#menu [data-a=section]'); A.fill('dialog input[name=name]', 'Archive'); A.click('dialog button[type=submit]')
    A.wait_for_selector('.sec'); A.click('#pages-back'); A.wait_for_selector('#library:not([hidden])')
    A.click('#lib-more'); pick(A, SAMPLES[:1], lambda: A.click('[data-a="samsung"]'))
    A.wait_for_selector('dialog[open] .imp-opts', timeout=60000)
    A.check('dialog[open] input[value=existing]')
    assert A.is_visible('dialog[open] select[name=nb]') and not A.is_visible('dialog[open] input[name=name]')
    A.wait_for_function("[...document.querySelector('dialog[open] select[name=sec]').options].some(o => o.text === 'Archive')")
    A.select_option('dialog[open] select[name=sec]', label='Archive')
    A.screenshot(path='/tmp/shots/import-existing.png')
    A.click('dialog[open] button[type=submit]')
    A.wait_for_selector('dialog[open] >> text=Imported into From my Galaxy', timeout=60000)
    A.click('dialog[open] button[type=submit]'); A.wait_for_timeout(800)
    sec = A.locator('.sec .pg-name').all_inner_texts()
    print('in Archive:', sec)
    assert len(sec) == 1 and ' 3 (' in sec[0]
    A.wait_for_timeout(3500)
    d = drive(); arch = folder(d, 'Archive')[0]
    assert [f for f in d if arch['id'] in f['parents'] and f['name'].endswith('.svg')], 'page files in the section folder'

    # 3b. Into a new section of a notebook you have.
    A.click('#pages-back'); A.wait_for_selector('#library:not([hidden])')
    A.click('#lib-more'); pick(A, SAMPLES[1:2], lambda: A.click('[data-a="samsung"]'))
    A.wait_for_selector('dialog[open] .imp-opts', timeout=60000)
    A.check('dialog[open] input[value=existing]')
    A.wait_for_function("[...document.querySelector('dialog[open] select[name=sec]').options].some(o => o.text === 'New section…')")
    assert not A.is_visible('dialog[open] input[name=secname]')
    A.select_option('dialog[open] select[name=sec]', label='New section…')
    assert A.is_visible('dialog[open] input[name=secname]')
    A.fill('dialog[open] input[name=secname]', 'Lectures')
    A.screenshot(path='/tmp/shots/import-newsec.png')
    A.click('dialog[open] button[type=submit]')
    A.wait_for_selector('dialog[open] >> text=Imported into From my Galaxy › Lectures', timeout=60000)
    A.click('dialog[open] button[type=submit]'); A.wait_for_timeout(800)
    heads = A.locator('.sec .sec-name').all_inner_texts()
    print('sections now:', heads, '| in Lectures:', A.locator('.sec', has_text='Lectures').locator('.pg-name').all_inner_texts())
    assert heads == ['Archive', 'Lectures'] and A.locator('.sec', has_text='Lectures').locator('.pg-name').count() == 1
    A.wait_for_timeout(3500)
    d = drive(); lec = folder(d, 'Lectures')
    assert len(lec) == 1 and [f for f in d if lec[0]['id'] in f['parents'] and f['name'].endswith('.svg')]
    A.click('#pages-back'); A.wait_for_selector('#library:not([hidden])')

    # 4. A new notebook for each.
    A.click('#lib-more'); pick(A, SAMPLES, lambda: A.click('[data-a="samsung"]'))
    A.wait_for_selector('dialog[open] .imp-opts', timeout=60000)
    A.check('dialog[open] input[value=each]'); A.click('dialog[open] button[type=submit]')
    A.wait_for_selector('dialog[open] >> text=new notebook', timeout=60000)
    A.click('dialog[open] button[type=submit]')
    A.wait_for_selector('#library:not([hidden])'); A.wait_for_timeout(1000)
    names = A.locator('.nb-title').all_inner_texts()
    print('notebooks:', names)
    assert len(names) == len(SAMPLES) + 1
    # Ink came across.
    d = drive()
    counts = [strokes(f) for f in d if f['mimeType'] == 'image/svg+xml' and not f['trashed']]
    print('pages saved:', len(counts), 'strokes', sum(counts))
    assert sum(counts) > 50
    b.close()
print('errors', errs)
assert not errs
