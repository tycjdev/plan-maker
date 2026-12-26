"""Builds a house in a real browser with the mouse, the way a person does, and checks every step.
   python tests/build_ui.py [folder for pictures]"""
import sys, os
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else None; bad = 0; n = 0
if OUT: os.makedirs(OUT, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); g = b.new_page(viewport={'width': 1600, 'height': 900}); er = []
    g.on('pageerror', lambda e: er.append(str(e) + str(e.stack)[:300])); g.on('console', lambda m: er.append(m.text) if m.type == 'error' else None)
    def ok(t, c, x=''):
        global bad, n; n += 1
        if not c: bad += 1; print('FAILED', t, x)
    J = g.evaluate; shot = lambda k: OUT and (g.wait_for_timeout(1500), g.screenshot(path=f'{OUT}/{k}.png'))
    PT = "([x,y])=>{const p=planMaker.plan(),m=document.querySelector('#paper .plan').getScreenCTM(),q=new DOMPoint((x-p.x)*100,(y-p.y)*100).matrixTransform(m);return [q.x,q.y]}"
    def at(x, y): return J(PT, [x, y])
    def drag(a, z, steps=6, stop=True):
        g.mouse.move(*a); g.mouse.down(); g.mouse.move((a[0] + z[0]) / 2, (a[1] + z[1]) / 2, steps=steps); g.mouse.move(*z, steps=steps)
        if stop: g.mouse.up(); g.wait_for_timeout(60)
    def tab(k): g.click(f'#dock [data-dock={k}]')
    def draw(kind, x, y, x2, y2): tab('rooms'); g.click(f'#dock [data-tool="room:{kind}"]'); drag(at(x, y), at(x2, y2))
    R = lambda: J("planMaker.api.run({do:'get_design'}).result"); tip = lambda: g.inner_text('#tip')
    g.goto('http://127.0.0.1:8170/'); g.wait_for_selector('#start[open]', timeout=30000); g.click('[data-tab=build]'); g.wait_for_timeout(400); shot('01-start'); g.fill('#lotw', '18'); g.fill('#lotd', '24'); g.press('#lotd', 'Tab'); g.click('#make'); g.wait_for_timeout(900); shot('02-empty')
    ok('an empty lot is open', J('planMaker.plan().built') and not R()['rooms'])
    draw('living', 3, 5, 8, 10); r = R()['rooms']; ok('a drawn room has the drawn size', len(r) == 1 and abs(r[0]['w'] - 5) < .06 and abs(r[0]['h'] - 5) < .06 and abs(r[0]['x'] - 3) < .06, r)
    draw('kitchen', 8.1, 5.1, 12, 10.1); r = R()['rooms']; ok('the next room clicks onto it', r[1]['x'] == r[0]['x'] + r[0]['w'] and r[1]['y'] == r[0]['y'], r)
    draw('bed', 4, 6, 9, 9); ok('a room on top of another is refused', len(R()['rooms']) == 2 and 'already here' in tip(), tip()); g.keyboard.press('Escape')
    draw('hall', 3, 10, 12, 11.2); draw('master', 3, 11.2, 7, 15); draw('bath', 7, 11.2, 9, 13.8); draw('bed', 9, 11.2, 12, 15); r = R()['rooms']; ok('six rooms', len(r) == 6, r); shot('03-rooms')
    g.click('#dock [data-tool="room:store"]'); g.mouse.move(*at(4, 7)); g.wait_for_timeout(120); ok('the shape follows the mouse and is red where it cannot go', J("!!document.querySelector('#ghost .no')")); shot('04-ghost'); g.mouse.move(*at(8, 14.6)); g.mouse.click(*at(8, 14.7)); r = R()['rooms']; ok('a click adds the usual size', len(r) == 7, tip())
    k = [q for q in R()['rooms'] if q['kind'] == 'store'][0]; J(f"planMaker.select({{k:'room',id:'{k['id']}'}})"); g.wait_for_timeout(100); drag(at(k['x'] + k['w'] / 2, k['y'] + k['h'] / 2), at(15, 18)); q = [q for q in R()['rooms'] if q['id'] == k['id']][0]; ok('a selected room moves with the mouse', abs(q['x'] + q['w'] / 2 - 15) < .2, q)
    e = J("(()=>{const b=document.querySelector('[data-size=se]').getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()"); z = at(q['x'] + q['w'] + 1, q['y'] + q['h'] + .5); drag(e, z); q2 = [t for t in R()['rooms'] if t['id'] == k['id']][0]; ok('a corner resizes it', abs(q2['w'] - q['w'] - 1) < .11 and abs(q2['h'] - q['h'] - .5) < .11, [q, q2]); g.keyboard.press('Delete'); ok('Delete removes it', len(R()['rooms']) == 6)
    g.keyboard.press('Control+z'); ok('undo brings it back', len(R()['rooms']) == 7); g.keyboard.press('Control+y'); ok('redo removes it again', len(R()['rooms']) == 6)
    tab('openings'); g.click('#dock [data-tool="open:door"]'); g.mouse.click(*at(5, 11.2)); ok('an inside door goes in the wall', len(R()['doors']) == 1, tip()); g.click('#dock [data-tool="open:big"]'); g.mouse.move(*at(5.5, 5.1)); g.wait_for_timeout(80); g.mouse.click(*at(5.5, 5.1)); w = R()['windows']; ok('a window goes in the outer wall', len(w) == 1 and w[0]['side'] == 'garden', w)
    drag(at(5.5, 5.1), at(6.2, 5.1)); w = R()['windows']; ok('a window slides along the wall', w and abs(w[0]['at'] - 6.2) < .15, w); shot('05-openings')
    g.click('#dock [data-act=openings]'); ok('the missing doors and windows are added', len(R()['doors']) >= 4 and len(R()['windows']) >= 5, [len(R()['doors']), len(R()['windows'])])
    tab('furniture'); g.click('#dock [data-tool=usofa]'); g.mouse.move(*at(5, 7)); g.mouse.click(*at(5, 8.6)); f = R()['furniture']; ok('a sofa stands in the living room', len(f) == 1 and f[0]['room'] == r[0]['id'], f)
    g.fill('#docksearch', 'tree'); g.wait_for_timeout(150); ok('search finds a tree', J("document.querySelectorAll('#dock .pick').length") > 0); g.click('#dock [data-tool=smalltree]'); g.mouse.click(*at(15.5, 6)); f = R()['furniture']; ok('a tree stands in the garden', f[-1]['room'] == 'out', f[-1]); g.fill('#docksearch', '')
    g.click('#dock [data-act=furnish]'); ok('the other rooms are furnished', len(R()['furniture']) > 14, len(R()['furniture'])); shot('06-furnished')
    tab('rooms'); g.click('#dock [data-tool="port:1"]'); g.mouse.move(*at(13.6, 12.3)); g.mouse.click(*at(13.6, 12.3)); ok('a carport for one car', (R()['parking'] or {}).get('cars') == 1, tip())
    g.click('#dock [data-act=check]'); g.wait_for_selector('#check[open]'); shot('07-check'); ok('the check finds nothing wrong', 'works' in g.inner_text('#check h2'), g.inner_text('#check')); g.click('#check [data-act=drawings]') if g.query_selector('#check [data-act=drawings]') else g.click('#check [data-act=shut]'); g.wait_for_timeout(300); ok('the drawings are there', J("!!document.querySelector('#paper .page')") and J('planMaker.pages().length') > 14); shot('08-drawing')
    g.click('#work [data-k=rooms]'); g.click('[data-level=add]'); g.wait_for_timeout(200); ok('a second floor', R()['floors'] == 2 and J('planMaker.S.floor') == 1); draw('bed', 3, 5, 7, 9); ok('a room upstairs', [q for q in R()['rooms'] if q['floor'] == 1], tip()); shot('09-upstairs'); g.click('[data-level=remove]'); ok('the floor goes away', R()['floors'] == 1)
    a = J("JSON.stringify(planMaker.api.run({do:'get_design'}).result)"); g.wait_for_timeout(500); g.reload(); g.wait_for_function('window.planMaker?.plan()'); g.wait_for_timeout(900); z = J("JSON.stringify(planMaker.api.run({do:'get_design'}).result)"); i = next((i for i in range(min(len(a), len(z))) if a[i] != z[i]), 0); ok('the house is still there after a reload', z == a, a[max(0, i - 90):i + 60] + '  >>>  ' + z[max(0, i - 90):i + 60])
    J("planMaker.lookAt('cut')"); shot('10-cut'); J("planMaker.lookAt('walk')"); shot('11-walk'); J("planMaker.lookAt('out')"); shot('12-out')
    g.goto('http://127.0.0.1:8170/#plot=18x25&beds=3&baths=2&floors=1&rooms=1&look=farm&plan=1&cars=2&garage=1&paint=wall.336655'); g.reload(); g.wait_for_function('window.planMaker?.plan()'); g.wait_for_timeout(900); ok('paint comes with the link', J('planMaker.S.theme.colors?.wall') == '#336655'); a = J("planMaker.inspect().filter(c=>!c.ok).length"); shot('13-ready'); g.click('#freely'); g.wait_for_timeout(500); ok('a ready house opens for free building', J('planMaker.plan().built') and J("planMaker.inspect().filter(c=>!c.ok&&c.must).length") == 0); shot('14-freed')
    ok('no errors on the page', not er, er[:5]); print(n, 'checks,', bad, 'failed'); b.close()
sys.exit(1 if bad else 0)
