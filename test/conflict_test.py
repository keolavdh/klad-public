import json, time
from playwright.sync_api import sync_playwright
URL='http://localhost:8787/'
errs=[]
def files(): time.sleep(0.6); return json.load(open('/tmp/drive.json'))
def pen(cdp, page, pts):
    bx=page.locator('#c-live').bounding_box(); s=bx['width']/794
    P=[(bx['x']+x*s, bx['y']+y*s) for x,y in pts]
    cdp.send('Input.dispatchMouseEvent',{'type':'mousePressed','x':P[0][0],'y':P[0][1],'button':'left','clickCount':1,'pointerType':'pen','force':.5})
    for x,y in P[1:]: cdp.send('Input.dispatchMouseEvent',{'type':'mouseMoved','x':x,'y':y,'button':'left','buttons':1,'pointerType':'pen','force':.5})
    cdp.send('Input.dispatchMouseEvent',{'type':'mouseReleased','x':P[-1][0],'y':P[-1][1],'button':'left','clickCount':1,'pointerType':'pen'})
with sync_playwright() as p:
    b=p.chromium.launch()
    A=b.new_context(viewport={'width':1194,'height':834}).new_page(); B=b.new_context(viewport={'width':1194,'height':834}).new_page()
    for pg in (A,B): pg.on('pageerror', lambda e: errs.append(str(e)))
    ca=A.context.new_cdp_session(A); cb=B.context.new_cdp_session(B)
    for pg in (A,B):
        pg.goto(URL); pg.wait_for_selector('.nb'); pg.click('[data-open]'); pg.click('[data-page="0"]'); pg.wait_for_selector('#editor:not([hidden])'); pg.wait_for_timeout(800)
    pen(cb,B,[(150+t*4,350) for t in range(40)]); B.wait_for_timeout(3500)
    pen(ca,A,[(150+t*4,420) for t in range(40)]); A.wait_for_timeout(4500)
    names=sorted(f['name'] for f in files() if f['mimeType']=='image/svg+xml' and not f['trashed'])
    print(names)
    print('A page:', A.inner_text('#page-name'), A.inner_text('#page-count'), '| toast:', A.inner_text('#toast') if A.is_visible('#toast') else '')
    assert any('conflict' in n for n in names)
    # offline: A goes offline, draws, comes back
    A.context.set_offline(True)
    pen(ca,A,[(150+t*4,500) for t in range(40)]); A.wait_for_timeout(3000)
    print('offline status:', A.inner_text('#editor [data-status]'))
    A.context.set_offline(False); A.evaluate("window.dispatchEvent(new Event('online'))"); A.wait_for_timeout(3500)
    print('back online status:', A.inner_text('#editor [data-status]'))
    b.close()
print('errors', errs)
