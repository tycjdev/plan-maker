"""Uses the app like a person would. Needs the app on port 8170 and Chrome. Pictures go to the folder given."""
import sys, threading, time
from playwright.sync_api import sync_playwright
out = sys.argv[1]; U = 'http://127.0.0.1:8170/'; good, bad = [], []; lock = threading.Lock()
def ok(name, cond, got=''):
    with lock: (good if cond else bad).append(f'{name} {got}')
def page(b, hash='#plot=16x22&beds=3&baths=2&floors=1&look=modern&plan=1', w=1500, h=950, **k):
    g = b.new_page(viewport={'width': w, 'height': h}, **k); g.set_default_timeout(12000); g.on('pageerror', lambda e: ok('page error', False, e)); g.on('console', lambda m: ok('console', False, m.text) if m.type == 'error' else None)
    g.goto(U + hash); g.wait_for_function('window.planMaker?.S.plans.length||document.body.classList.contains("empty")'); g.wait_for_timeout(700); return g
P = 'planMaker.plan()'
def plan(b):
    g = page(b); area = f'{P}.floors[0].reduce((t,r)=>t+r.w*r.h,0)'
    a0 = g.evaluate(area); w0 = g.evaluate(f'JSON.stringify({P}.floors)'); tri = g.evaluate('planMaker.stage.stats().triangles')
    i = g.evaluate("(()=>{const w=planMaker.movable().filter(w=>!w.locked);return w.findIndex(x=>x.names.some(n=>n.startsWith('Bedroom')))})()")
    c = g.locator(f'#paper [data-wall="{i}"] circle').bounding_box(); v = 'v' in g.locator(f'#paper [data-wall="{i}"]').get_attribute('class').split()
    x, y = c['x'] + c['width'] / 2, c['y'] + c['height'] / 2; g.mouse.move(x, y); g.mouse.down()
    for k in range(1, 9): g.mouse.move(x + (k * 3 if v else 0), y + (0 if v else k * 3))
    g.mouse.up(); g.wait_for_timeout(400); ok('dragging moves the wall', g.evaluate(f'JSON.stringify({P}.floors)') != w0); ok('no gap appears', abs(g.evaluate(area) - a0) < .01); ok('undo is offered', g.is_enabled('#undo')); g.screenshot(path=f'{out}/drag.png')
    g.click('#undo'); g.wait_for_timeout(300); ok('undo puts it back', g.evaluate(f'JSON.stringify({P}.floors)') == w0)
    x0 = g.evaluate(f"(()=>{{const w=planMaker.movable().filter(w=>!w.locked);return w.findIndex(x=>x.v&&x.names.some(n=>n.startsWith('Bedroom'))&&x.names.length===2)}})()"); g.locator(f'#paper [data-wall="{x0}"]').focus()
    for _ in range(16): g.keyboard.press('ArrowRight')
    g.wait_for_timeout(300); ok('squeezing a room is noticed', 'fixing' in g.inner_text('#verdict'), g.inner_text('#verdict')); g.screenshot(path=f'{out}/bad.png')
    g.locator('#choices button').nth(1).click(); g.wait_for_timeout(200)
    di = g.evaluate(f"{P}.doors.findIndex(d=>d.into&&!d.front&&!d.glass&&{P}.floors[0].find(r=>r.key===d.into).name.startsWith('Bedroom'))"); door = lambda: g.evaluate(f"(d=>[d.hinge,!!d.out,d.pos])({P}.doors[{di}])"); d0 = door(); seen = [tuple(d0[:2])]
    for k in range(5):
        q = g.locator(f'#paper [data-door="{di}"] .hold').bounding_box(); g.mouse.click(q['x'] + q['width'] / 2, q['y'] + q['height'] / 2); g.wait_for_timeout(120); seen.append(tuple(door()[:2]))
        if k == 2: g.screenshot(path=f'{out}/door.png'); ok('swinging into the hall is noticed', g.evaluate("planMaker.inspect().some(c=>!c.ok&&/hall/i.test(c.text))"))
    ok('four swings, then back to the first', len(set(seen)) == 4 and seen[0] == seen[1] == seen[5], seen)
    q = g.locator(f'#paper [data-door="{di}"] .hold').bounding_box(); x, y = q['x'] + q['width'] / 2, q['y'] + q['height'] / 2; v = q['height'] > q['width']; g.mouse.move(x, y); g.mouse.down()
    for s in range(1, 7): g.mouse.move(x + (0 if v else s * 8), y + (s * 8 if v else 0))
    g.mouse.up(); p1 = door()[2]; g.mouse.move(5, 5)
    if p1 == d0[2]:
        g.mouse.move(x, y); g.mouse.down(); [g.mouse.move(x - (0 if v else s * 8), y - (s * 8 if v else 0)) for s in range(1, 7)]; g.mouse.up(); p1 = door()[2]
    ok('a door slides', p1 != d0[2], (d0, p1)); g.click('#undo'); ok('undo moves the door back', door()[2] == d0[2], door())
    g.click('#units'); ok('feet', '′' in g.inner_text('#paper') and '′' in g.inner_text('#sum'), g.inner_text('#sum')); g.click('#units')
    for k in (2, 0): g.locator('#choices button').nth(k).click(); g.wait_for_timeout(100); ok('each plan keeps its own state', ('No problems' in g.inner_text('#verdict')) == (k > 0) and g.is_enabled('#undo') == (k == 0), k)
    g.close()
def mid(g, sel):
    q = g.locator(sel).first.bounding_box(); return q['x'] + q['width'] / 2, q['y'] + q['height'] / 2
def drag(g, a, d):
    g.mouse.move(*a); g.mouse.down(); [g.mouse.move(a[0] + d[0] * k / 6, a[1] + d[1] * k / 6) for k in range(1, 7)]; g.mouse.up(); g.wait_for_timeout(150)
def spot(g, x, y):
    return tuple(g.evaluate(f"(()=>{{const m=document.querySelector('#paper .plan').getScreenCTM(),p=new DOMPoint({x}*100,{y}*100).matrixTransform(m);return[p.x,p.y]}})()"))
def edit(b):
    """Every part of the house can be picked, changed, moved, added, removed and brought back."""
    g = page(b, '#plot=18x24&beds=3&baths=2&floors=1&look=modern&plan=1', 1700, 960); n = lambda k: g.evaluate(f'{P}.{k}.length'); W, H = g.evaluate(f'[{P}.w,{P}.h]')
    k = g.evaluate(f"{P}.windows.find(w=>w.hi-w.lo>.6).key"); w = lambda: g.evaluate(f"(w=>w&&[w.pos,w.width,w.sill,w.v])({P}.windows.find(w=>w.key==='{k}'))"); a = w(); q = mid(g, f'[data-win="{k}"]'); g.mouse.click(*q); ok('a window can be picked', g.inner_text('#panel h2').startswith('Window')); d = 40 if a[0] < g.evaluate(f"(w=>(w.lo+w.hi)/2)({P}.windows.find(w=>w.key==='{k}'))") else -40; drag(g, q, (0, d) if a[3] else (d, 0)); ok('a window slides', w()[0] != a[0], (a, w()))
    g.fill('#panel [data-f=width]', '0.9'); g.keyboard.press('Tab'); ok('a window changes size', w()[1] == .9, w()); g.fill('#panel [data-f=sill]', '1.2'); g.keyboard.press('Tab'); ok('and height', w()[2] == 1.2); c = n('windows'); g.click('#panel [data-do=remove]'); ok('a window goes away', n('windows') == c - 1); g.click('#undo'); ok('and comes back', n('windows') == c and w()[2] == 1.2, w())
    g.click('[data-tool=win]'); r = g.evaluate(f"(r=>[r.x,r.y,r.w,r.h])({P}.floors[0].find(r=>r.kind==='bed'))"); x = .1 if r[0] < .02 else W - .1; g.mouse.click(*spot(g, x, r[1] + r[3] * .15) if r[0] < .02 or r[0] + r[2] > W - .02 else spot(g, r[0] + r[2] * .15, .1 if r[1] < .02 else H - .1)); g.wait_for_timeout(150); ok('a new window', n('windows') == c + 1, (r, W, H)); ok('that overlaps nothing', 'No problems' in g.inner_text('#verdict'), g.inner_text('#verdict'))
    i0 = g.evaluate("import('/js/furniture.js').then(m=>m.furnish(planMaker.plan()).length)"); items = "import('/js/furniture.js').then(m=>m.furnish(planMaker.plan()))"; g.fill('#docksearch', 'armchair'); g.click('#dock [data-tool=chair]'); lv = g.evaluate(f"(r=>[r.x,r.y,r.w,r.h])({P}.floors[0].find(r=>r.kind==='living'))"); g.mouse.click(*spot(g, lv[0] + lv[2] / 2, lv[1] + lv[3] / 2)); g.wait_for_timeout(200); ok('furniture is added', g.evaluate(items + ".then(l=>l.length)") == i0 + 1)
    last = items + ".then(l=>(i=>[i.x,i.y,i.side])(l.at(-1)))"; p0 = g.evaluate(last); drag(g, spot(g, p0[0] + .4, p0[1] + .4), (45, 30)); p1 = g.evaluate(last); ok('and dragged', p1[:2] != p0[:2], (p0, p1)); g.keyboard.press('r'); ok('and turned', g.evaluate(last)[2] != p1[2]); g.keyboard.press('Delete'); ok('and removed', g.evaluate(items + ".then(l=>l.length)") == i0)
    g.mouse.click(*spot(g, r[0] + r[2] * .5, r[1] + r[3] - .3)); g.evaluate("planMaker.select({k:'room',id:planMaker.plan().floors[0].find(r=>r.kind==='bed').key})"); g.fill('#panel [data-f=name]', 'Kids <b>'); g.keyboard.press('Tab'); ok('a room is renamed, safely', 'Kids <b>' in g.inner_text('#paper')); g.select_option('#panel [data-f=floor]', 'walnut'); g.locator('#panel [data-c=wall]').nth(6).click(); ok('floor and wall color', g.evaluate(f"Object.values({P}.finish)[0].floor") == 'walnut' and g.evaluate(f"Object.values({P}.finish)[0].wall").startswith('#')); g.screenshot(path=f'{out}/room.png')
    c = n('cuts'); g.click('[data-tool=cut]'); a = spot(g, W * .3, -.3); z = spot(g, W * .3, H + .3); drag(g, a, (z[0] - a[0], z[1] - a[1])); g.wait_for_timeout(1300); ok('a section is dropped', n('cuts') == c + 1 and g.evaluate('planMaker.stage.mode') == 'section'); g.screenshot(path=f'{out}/section.png'); at = g.evaluate(f'{P}.cuts.at(-1).at'); q = spot(g, at, H * .97); el = g.evaluate(f'document.elementFromPoint({q[0]},{q[1]}).outerHTML.slice(0,200)'); drag(g, q, (30, 0)); ok('the section moves when dragged', g.evaluate(f'{P}.cuts.at(-1).at') > at, (el, at, g.evaluate(f'{P}.cuts.at(-1).at'))); no = g.evaluate("planMaker.pages().find(s=>s.title==='Sections').no"); g.click('#panel [data-do=page]'); ok('and drawn', 'Section C' in g.inner_text('#paper'), no); g.click('#work [data-k=rooms]')
    c = n('cams'); g.click('[data-tool=cam]'); a = spot(g, lv[0] + .6, lv[1] + lv[3] - .6); drag(g, a, (60, -40)); g.wait_for_timeout(500); ok('a camera is dropped', n('cams') == c + 1 and g.evaluate('planMaker.stage.mode') == 'photo'); y = g.evaluate(f'{P}.cams.at(-1).yaw'); s = g.locator('#stage canvas').bounding_box(); drag(g, (s['x'] + 300, s['y'] + 250), (80, 0)); ok('and aimed in the picture', g.evaluate(f'{P}.cams.at(-1).yaw') != y); g.screenshot(path=f'{out}/camera.png')
    g.click('#work [data-k=power]'); c = g.evaluate('planMaker.eng().el.outlets.length'); g.click('[data-tool=outlet]'); g.mouse.click(*spot(g, r[0] + r[2] * .5, r[1] + r[3] * .5)); g.wait_for_timeout(150); ok('an outlet is added and gets a breaker', g.evaluate('planMaker.eng().el.outlets.length') == c + 1 and 'Breaker' in g.inner_text('#panel'), g.inner_text('#panel')); g.screenshot(path=f'{out}/power.png')
    g.click('#work [data-k=structure]'); f = "Math.max(...planMaker.eng().st.columns.map(c=>c.foot.b))"; a = g.evaluate(f); g.select_option('[data-f="st.soil"]', '50'); ok('soft soil makes bigger footings', g.evaluate(f) > a, (a, g.evaluate(f))); g.mouse.click(*mid(g, '#paper [data-col]')); ok('a column tells what it carries', 'kN' in g.inner_text('#panel'), g.inner_text('#panel')); g.screenshot(path=f'{out}/frame.png')
    g.click('#work [data-k=plumbing]'); g.select_option('[data-f="pl.waste"]', 'septic'); ok('septic tank', 'Septic tank' in g.inner_text('#panel')); g.click('#work [data-k=cost]'); g.locator('[data-price]').first.fill('10'); g.keyboard.press('Tab'); ok('prices add up', g.inner_text('#total') != '$0', g.inner_text('#total')); g.screenshot(path=f'{out}/cost.png')
    for no in g.evaluate('planMaker.pages().map(s=>s.no)'): g.click(f'#pages [data-k="{no}"]'); t = g.inner_text('#paper'); (no in t and 'NaN' not in t and 'undefined' not in t) or ok(f'page {no}', False)
    with g.expect_download() as d: g.click('#cad')
    ok('AutoCAD file', d.value.suggested_filename == 'my-house.dxf'); state = "JSON.stringify(planMaker.project().edits)"; a = g.evaluate(state)
    with g.expect_download() as d: g.click('#keep')
    d.value.save_as(f'{out}/house.plan.json'); g.wait_for_timeout(500); g.reload(); g.wait_for_function('window.planMaker?.S.plans.length'); g.wait_for_timeout(500); ok('everything is still there after a reload', g.evaluate(state) == a); g.evaluate('localStorage.clear()'); g.goto('about:blank'); g.goto(U + '#plot=16x22&beds=2'); g.wait_for_function('window.planMaker?.S.plans.length'); g.set_input_files('#file', f'{out}/house.plan.json'); g.wait_for_timeout(800); ok('a saved file opens the same', g.evaluate(state) == a); open(f'{out}/broken.json', 'w').write('{"app":"x"'); g.set_input_files('#file', f'{out}/broken.json'); g.wait_for_timeout(200); ok('a broken file is refused', 'damaged' in g.inner_text('#tip')); g.close()
def sizes(b):
    """The room sizes in the start window make the house really larger or smaller."""
    g = page(b, '#plot=20x26&beds=3&baths=2&floors=1'); A = "(p=>p.floors.flat().reduce((t,r)=>t+r.w*r.h,0))(planMaker.plan())"; got = {}
    for name in ('Normal', 'Larger', 'Smaller', 'Normal'): g.click('#change'); g.locator('#start .house-side button', has_text=name).first.click(); g.click('#make'); g.wait_for_timeout(1300); a = g.evaluate(A); ok(name + ' is the same again', name not in got or abs(got[name] - a) < .01); got[name] = a
    ok('larger rooms make a clearly larger house', got['Larger'] > got['Normal'] * 1.12, got); ok('smaller rooms make a smaller house', got['Smaller'] < got['Normal'] * .95, got); g.close()
def server(b):
    import http.client, json
    def ask(m, path, head=None, body=None): c = http.client.HTTPConnection('127.0.0.1', 8170, timeout=8); c.request(m, path, body, head or {}); r = c.getresponse(); r.read(); return r.status
    ok('other websites are refused', ask('POST', '/api/photo', {'Origin': 'http://evil.test', 'X-Plan-Maker': '1'}, '{}') == 403 and ask('POST', '/api/photo', {}, '{}') == 403 and ask('GET', '/', {'Host': 'evil.test'}) == 403); ok('private files stay private', all(ask('GET', p) == 404 for p in ('/server.py', '/.git/config', '/render/house.py', '/%2egit/config', '/render/out/../cache/look.txt', '/render%2Fcache/look.txt'))); ok('nonsense is refused', ask('POST', '/api/photo', {'X-Plan-Maker': '1'}, '{"meshes":1}') == 400)
def notes(b):
    """A description in plain words becomes choices, and the choices become a house."""
    g = page(b); g.click('#change'); g.fill('#text', 'My mom lives with us, four bedrooms and 3 baths on two floors, plot 60 x 80 ft. I love cooking, garage for two cars, a farmhouse look and a swimming pool'); g.wait_for_timeout(1200); t = g.inner_text('#heard'); ok('note understood', all(x in t.lower() for x in ['4 bedrooms', '3 bath', '2 floors', 'parents', 'kitchen', 'garage', 'farmhouse']), t); ok('says what it cannot do', 'swimming pool' in t, t); g.screenshot(path=f'{out}/note.png')
    g.click('#make'); g.wait_for_timeout(1500); ok('note becomes plans', g.evaluate('planMaker.S.plans.length') >= 1 and g.evaluate(f'{P}.floors.length') == 2 and g.evaluate("planMaker.S.brief.car") == 2 and g.evaluate("planMaker.S.brief.garage")); url = g.url; h = g.evaluate(f'JSON.stringify({P}.floors)'); g.goto('about:blank'); g.goto(url); g.wait_for_function('window.planMaker?.S.plans.length'); ok('the link opens the same plan', g.evaluate(f'JSON.stringify({P}.floors)') == h); g.click('#change'); g.fill('#text', 'purple dragons'); g.wait_for_timeout(1000); ok('nonsense is admitted', 'Nothing in this' in g.inner_text('#heard'), g.inner_text('#heard')); g.close()
    g = page(b, '#plot=9x12&beds=4&baths=2&floors=1'); ok('too small is explained', g.is_visible('#none') and g.locator('#fixes button').count() > 0, g.inner_text('#none')); g.screenshot(path=f'{out}/none.png'); g.locator('#fixes button').last.click(); g.wait_for_timeout(900); ok('the offered fix works', not g.is_visible('#none')); g.close()
def walk(b):
    g = page(b, '#plot=16x24&beds=4&baths=3&floors=2&look=sunny&with=parents'); g.click('#looks [data-k=walk]'); g.wait_for_timeout(300); ok('starts outside', g.inner_text('#room') == 'Outside', g.inner_text('#room')); g.keyboard.down('ArrowUp'); g.wait_for_timeout(1500); g.keyboard.up('ArrowUp'); ok('walks in by the front door', g.evaluate('planMaker.stage.you.room') != 'Outside', g.evaluate('planMaker.stage.you.room'))
    r = g.evaluate("""async()=>{const {stairFrame}=await import('./js/house3d.js');const s=planMaker.stage,p=planMaker.plan(),st=p.floors[0].find(r=>r.kind==='stair'),k=stairFrame(p,st),go=(a,b)=>{const[x,z]=k.at(a,b);for(let i=0;i<200;i++){const y=s.you,dx=x-y.x,dz=z-y.z,L=Math.hypot(dx,dz);if(L<.05)break;if(!s.step(dx/L*Math.min(.05,L),dz/L*Math.min(.05,L)))break}};const [x,z]=k.at(-.5,k.W/4);s.put(x,z,0);go(k.D-.45,k.W/4);const mid=s.you.y;go(k.D-.45,k.W*.75);go(-.5,k.W*.75);const up={mid,y:s.you.y,room:s.you.room};
      const w=p.walls.find(w=>w.floor===0&&w.to-w.from>2&&!p.doors.some(d=>d.floor===0&&d.v===w.v&&Math.abs(d.at-w.at)<.02));let through=null;if(w){const m=(w.from+w.to)/2;s.put(w.v?w.at-.5:m,w.v?m:w.at-.5,0);for(let i=0;i<40;i++)s.step(w.v?.05:0,w.v?0:.05);through=(w.v?s.you.x:s.you.z)>w.at}return{...up,through}}""")
    ok('stairs lead upstairs', abs(r['y'] - 3.25) < .02 and r['room'] in ('Hall',), r); ok('walls stop you', not r['through'], r); g.screenshot(path=f'{out}/up.png')
    g.click('#looks [data-k=cut]'); g.locator('#levels button').nth(1).click(); g.wait_for_timeout(2600); g.screenshot(path=f'{out}/cut2.png'); g.click('#looks [data-k=out]'); g.locator('#hour').evaluate("e=>{e.value=18.4;e.dispatchEvent(new Event('input'))}"); g.wait_for_timeout(1600); g.screenshot(path=f'{out}/dusk.png')
    n0 = g.evaluate('planMaker.stage.stats().geometries')
    for t in ['modern', 'farm', 'sunny'] * 3: g.select_option('#style', t)
    g.wait_for_timeout(200); n1 = g.evaluate('planMaker.stage.stats().geometries'); ok('memory stays flat', n1 <= n0 + 4, (n0, n1)); ms = g.evaluate("(()=>{const t=performance.now();for(let i=0;i<5;i++)planMaker.stage.show(planMaker.plan(),'sunny',{keep:true});return (performance.now()-t)/5})()"); ok('rebuild is quick', ms < 60, round(ms)); g.close()
def phone(b):
    g = page(b, w=390, h=844, has_touch=True, is_mobile=True, device_scale_factor=2); ok('no sideways scroll', g.evaluate('document.documentElement.scrollWidth') <= 390, g.evaluate('document.documentElement.scrollWidth')); g.wait_for_timeout(2500); g.screenshot(path=f'{out}/phone.png', full_page=True); g.close()
    g = page(b); g.wait_for_timeout(3000); g.screenshot(path=f'{out}/modern.png'); g.click('#looks [data-k=walk]'); g.evaluate("(()=>{const r=planMaker.plan().floors[0].find(r=>r.kind==='living');planMaker.stage.put(r.x+r.w*.8,r.y+r.h*.9,0,.5)})()"); g.wait_for_timeout(300); g.screenshot(path=f'{out}/inside.png'); g.close()
def run(f):
    try:
        with sync_playwright() as p: b = p.chromium.launch(channel='chrome', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); f(b); b.close()
    except Exception as e: ok(f.__name__, False, str(e)[:500])
only = sys.argv[2:]; fs = [f for f in (plan, notes, walk, phone, edit, server, sizes) if not only or f.__name__ in only]; ts = [threading.Thread(target=run, args=(f,)) for f in fs]; [(t.start(), time.sleep(1.5)) for t in ts]; [t.join() for t in ts]
print(len(good), 'passed'); print('\n'.join('FAILED ' + x for x in bad)); sys.exit(bool(bad))
