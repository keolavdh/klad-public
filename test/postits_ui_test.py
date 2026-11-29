# Post-its: board card in the library, new notes (square, coloured), colour change, reorder,
# Drive files, the board kept out of the notebook list, dark mode.
import json, time, math
from playwright.sync_api import sync_playwright
exec(open('test/conflict_test.py').read().split('with sync_playwright')[0])
exec(open('test/sections_ui_test.py').read().split('names = lambda')[0].split("exec(open('test/conflict_test.py')")[1].split('\n', 1)[1])

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1194, 'height': 834}, device_scale_factor=2, has_touch=True)
    A = ctx.new_page(); ca = ctx.new_cdp_session(A)
    errs = []; A.on('pageerror', lambda e: errs.append(str(e))); A.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    A.goto(URL); A.wait_for_selector('#library:not([hidden])')
    print('library card:', A.inner_text('[data-board]').replace('\n', ' | '))
    A.click('[data-board]'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(600)
    print('board title:', A.inner_text('#pages-kind'), '/', A.inner_text('#pages-name'), '| notes:', A.locator('.pg').count())
    A.screenshot(path='/tmp/board-empty.png')

    def write_note(words):
        A.click('#pages-add'); A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(500)
        for j in range(words):
            pen(ca, A, [(160 + t * 5, 180 + j * 40 + 8 * math.sin(t / 3)) for t in range(60)])
        A.wait_for_timeout(300)

    write_note(2)
    box = A.locator('#page').bounding_box()
    print('note editor is square:', round(box['width']), 'x', round(box['height']), '| label:', A.inner_text('#page-name'))
    # change colour to pink from the editor menu
    A.click('#ed-more'); A.click('#menu [data-cp="#FBCFE0"]'); A.wait_for_timeout(300); A.keyboard.press('Escape')
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(600)
    write_note(1)   # new notes use the last colour, and go first
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(600)
    write_note(3)
    A.click('#back'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(4000)
    ids = lambda: A.eval_on_selector_all('.pg', 'els => els.map(e => e.dataset.id)')
    print('notes on board:', A.locator('.pg').count())
    # colour via thumbnail menu: first note to blue
    A.locator('.pg').first.locator('[data-pgmore]').click(); A.click('#menu [data-cp="#CDE6FB"]'); A.wait_for_timeout(600)
    # drag last note to front
    before = ids()
    f = A.locator('.pg').first.bounding_box()
    mouse_drag(A, A.locator('.pg').last, f['x'] + 10, f['y'] + f['height'] / 2)
    after = ids()
    print('drag moved last to first:', after[0] == before[-1])
    A.wait_for_timeout(4000)
    A.screenshot(path='/tmp/board.png')

    d = drive_state()
    board = [f for f in d.values() if f['name'] == 'Post-its'][0]
    notes = [f for f in d.values() if board['id'] in f['parents'] and f['name'].endswith('.svg') and not f['trashed']]
    def col(f):
        m = json.loads(f['content'].split('<![CDATA[')[1].split(']]>')[0]); return m.get('note')
    print('board folder kind:', board['appProperties'].get('kind'), '| files:', sorted((n['name'], col(n), 'viewBox="0 0 600 600"' in n['content']) for n in notes))

    # library: board not listed as a notebook; count shown
    A.click('#pages-back'); A.wait_for_selector('#library:not([hidden])'); A.wait_for_timeout(800)
    print('library notebooks:', A.locator('[data-open]').count(), '| card:', A.inner_text('[data-board]').replace('\n', ' | '))
    # reopen and dark mode
    A.emulate_media(color_scheme='dark')
    A.click('[data-board]'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(1500)
    A.screenshot(path='/tmp/board-dark.png')
    A.locator('.pg-open').first.click(); A.wait_for_selector('#editor:not([hidden])'); A.wait_for_timeout(600)
    A.screenshot(path='/tmp/note-editor-dark.png')
    # export menu
    A.click('#share'); print('share menu:', A.locator('#menu .item').all_inner_texts()); A.keyboard.press('Escape')
    # delete from editor -> back to board
    n0 = len(notes)
    A.click('#ed-more'); A.click('#menu [data-a=delpage]'); A.click('dialog button[type=submit]'); A.wait_for_selector('#pages:not([hidden])'); A.wait_for_timeout(500)
    print('after delete:', A.locator('.pg').count(), 'of', n0)
    # phone
    A.set_viewport_size({'width': 390, 'height': 844}); A.wait_for_timeout(500); A.screenshot(path='/tmp/board-phone.png')
    b.close()
print('errors', errs)
