"""Uses the app like a person would. Needs the app on port 8170 and Chrome. Pictures go to the folder given."""
import sys, threading, time
from playwright.sync_api import sync_playwright
out = sys.argv[1]; U = 'http://127.0.0.1:8170/'; good, bad = [], []; lock = threading.Lock()
def ok(name, cond, got=''):
    with lock: (good if cond else bad).append(f'{name} {got}')
def page(b, hash='', w=1500, h=950, **k):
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
    g.mouse.up(); g.wait_for_timeout(400); ok('dragging moves the wall', g.evaluate(f'JSON.stringify({P}.floors)') != w0); ok('no gap appears', abs(g.evaluate(area) - a0) < .01); ok('tip offers undo', g.locator('#undo').count() == 1); g.screenshot(path=f'{out}/drag.png')
    g.click('#undo'); g.wait_for_timeout(300); ok('undo puts it back', g.evaluate(f'JSON.stringify({P}.floors)') == w0)
    x0 = g.evaluate(f"(()=>{{const w=planMaker.movable().filter(w=>!w.locked);return w.findIndex(x=>x.v&&x.names.some(n=>n.startsWith('Bedroom'))&&x.names.length===2)}})()"); g.locator(f'#paper [data-wall="{x0}"]').focus()
    for _ in range(16): g.keyboard.press('ArrowRight')
    g.wait_for_timeout(300); ok('squeezing a room is noticed', 'fixing' in g.inner_text('#verdict'), g.inner_text('#verdict')); g.screenshot(path=f'{out}/bad.png')
    g.locator('#choices button').nth(1).click(); g.wait_for_timeout(200)
    di = g.evaluate(f"{P}.doors.findIndex(d=>d.into&&!d.front&&!d.glass&&{P}.floors[0].find(r=>r.key===d.into).name.startsWith('Bedroom'))"); door = lambda: g.evaluate(f"(d=>[d.hinge,!!d.out,d.pos])({P}.doors[{di}])"); d0 = door(); seen = [tuple(d0[:2])]
    for k in range(4):
        q = g.locator(f'#paper [data-door="{di}"] .hold').bounding_box(); g.mouse.click(q['x'] + q['width'] / 2, q['y'] + q['height'] / 2); g.wait_for_timeout(120); seen.append(tuple(door()[:2]))
        if k == 1: g.screenshot(path=f'{out}/door.png'); ok('swinging into the hall is noticed', 'Swings into the hall' in g.inner_text('#checks'))
    ok('four swings, then back to the first', len(set(seen)) == 4 and seen[0] == seen[4], seen)
    q = g.locator(f'#paper [data-door="{di}"] .hold').bounding_box(); x, y = q['x'] + q['width'] / 2, q['y'] + q['height'] / 2; v = q['height'] > q['width']; g.mouse.move(x, y); g.mouse.down()
    for s in range(1, 7): g.mouse.move(x + (0 if v else s * 8), y + (s * 8 if v else 0))
    g.mouse.up(); p1 = door()[2]; g.mouse.move(5, 5)
    if p1 == d0[2]:
        g.mouse.move(x, y); g.mouse.down(); [g.mouse.move(x - (0 if v else s * 8), y - (s * 8 if v else 0)) for s in range(1, 7)]; g.mouse.up(); p1 = door()[2]
    ok('a door slides', p1 != d0[2], (d0, p1)); g.click('#undo'); ok('undo moves the door back', door()[2] == d0[2], door())
    g.click('#units'); ok('feet', '′' in g.inner_text('#paper') and g.input_value('#width') == '52', g.input_value('#width')); g.click('#units')
    for k in (2, 0): g.locator('#choices button').nth(k).click(); g.wait_for_timeout(100); ok('each plan keeps its own state', ('no problems' in g.inner_text('#verdict')) == (k > 0) and (g.locator('#undo').count() == 1) == (k == 0), k)
    g.close()
def notes(b):
    g = page(b); g.fill('#text', 'My mom lives with us, four bedrooms and 3 baths on two floors, plot 60 x 80 ft. I love cooking, two cars, a farmhouse look and a swimming pool'); g.click('#note button'); g.wait_for_timeout(1500); t = g.inner_text('#heard'); ok('note understood', all(x in t for x in ['4 bedrooms', '3 baths', 'two floors', 'parents', 'big kitchen', 'carport', 'Farmhouse', '18.5 × 24.5']), t); ok('says what it cannot do', 'swimming pool' in t and 'more than one car' in t, t)
    ok('note becomes plans', g.evaluate('planMaker.S.plans.length') >= 1 and g.evaluate(f'{P}.floors.length') == 2); g.wait_for_timeout(3500); g.screenshot(path=f'{out}/note.png', full_page=True); url = g.url; h = g.evaluate(f'JSON.stringify({P}.floors)'); g.goto('about:blank'); g.goto(url); g.wait_for_function('window.planMaker?.S.plans.length'); ok('the link opens the same plan', g.evaluate(f'JSON.stringify({P}.floors)') == h)
    g.fill('#text', 'purple dragons'); g.click('#note button'); ok('nonsense is admitted', 'did not find' in g.inner_text('#heard')); g.close()
    g = page(b, '#plot=9x12&beds=4&baths=2&floors=1'); ok('too small is explained', g.is_visible('#none') and g.locator('#fixes button').count() > 0, g.inner_text('#none')); g.screenshot(path=f'{out}/none.png'); g.locator('#fixes button').first.click(); g.wait_for_timeout(900); ok('the offered fix works', not g.is_visible('#none')); g.close()
def walk(b):
    g = page(b, '#plot=16x24&beds=4&baths=3&floors=2&look=sunny&with=parents'); g.click('#looks [data-k=walk]'); g.wait_for_timeout(300); ok('starts outside', g.inner_text('#room') == 'Outside', g.inner_text('#room')); g.keyboard.down('ArrowUp'); g.wait_for_timeout(1500); g.keyboard.up('ArrowUp'); ok('walks in by the front door', g.evaluate('planMaker.stage.you.room') != 'Outside', g.evaluate('planMaker.stage.you.room'))
    r = g.evaluate("""async()=>{const {stairFrame}=await import('./js/house3d.js');const s=planMaker.stage,p=planMaker.plan(),st=p.floors[0].find(r=>r.kind==='stair'),k=stairFrame(p,st),go=(a,b)=>{const[x,z]=k.at(a,b);for(let i=0;i<200;i++){const y=s.you,dx=x-y.x,dz=z-y.z,L=Math.hypot(dx,dz);if(L<.05)break;if(!s.step(dx/L*Math.min(.05,L),dz/L*Math.min(.05,L)))break}};const [x,z]=k.at(-.5,k.W/4);s.put(x,z,0);go(k.D-.45,k.W/4);const mid=s.you.y;go(k.D-.45,k.W*.75);go(-.5,k.W*.75);const up={mid,y:s.you.y,room:s.you.room};
      const w=p.walls.find(w=>w.floor===0&&w.to-w.from>2&&!p.doors.some(d=>d.floor===0&&d.v===w.v&&Math.abs(d.at-w.at)<.02));let through=null;if(w){const m=(w.from+w.to)/2;s.put(w.v?w.at-.5:m,w.v?m:w.at-.5,0);for(let i=0;i<40;i++)s.step(w.v?.05:0,w.v?0:.05);through=(w.v?s.you.x:s.you.z)>w.at}return{...up,through}}""")
    ok('stairs lead upstairs', abs(r['y'] - 3.25) < .02 and r['room'] in ('Hall',), r); ok('walls stop you', not r['through'], r); g.screenshot(path=f'{out}/up.png')
    g.click('#looks [data-k=cut]'); g.locator('#levels button').nth(1).click(); g.wait_for_timeout(2600); g.screenshot(path=f'{out}/cut2.png'); g.click('#looks [data-k=out]'); g.locator('#hour').evaluate("e=>{e.value=18.4;e.dispatchEvent(new Event('input'))}"); g.wait_for_timeout(1600); g.screenshot(path=f'{out}/dusk.png')
    n0 = g.evaluate('planMaker.stage.stats().geometries')
    for t in ['modern', 'farm', 'sunny'] * 3: g.click(f'#themes [data-k={t}]')
    g.wait_for_timeout(200); n1 = g.evaluate('planMaker.stage.stats().geometries'); ok('memory stays flat', n1 <= n0 + 4, (n0, n1)); ms = g.evaluate("(()=>{const t=performance.now();for(let i=0;i<5;i++)planMaker.stage.show(planMaker.plan(),'sunny',{keep:true});return (performance.now()-t)/5})()"); ok('rebuild is quick', ms < 60, round(ms)); g.close()
def phone(b):
    g = page(b, w=390, h=844, has_touch=True, is_mobile=True, device_scale_factor=2); ok('no sideways scroll', g.evaluate('document.documentElement.scrollWidth') <= 390, g.evaluate('document.documentElement.scrollWidth')); g.wait_for_timeout(2500); g.screenshot(path=f'{out}/phone.png', full_page=True); g.close()
    g = page(b); g.wait_for_timeout(3000); g.screenshot(path=f'{out}/modern.png'); g.click('#looks [data-k=walk]'); g.evaluate("(()=>{const r=planMaker.plan().floors[0].find(r=>r.kind==='living');planMaker.stage.put(r.x+r.w*.8,r.y+r.h*.9,0,.5)})()"); g.wait_for_timeout(300); g.screenshot(path=f'{out}/inside.png'); g.close()
def run(f):
    try:
        with sync_playwright() as p: b = p.chromium.launch(channel='chrome', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); f(b); b.close()
    except Exception as e: ok(f.__name__, False, str(e)[:500])
ts = [threading.Thread(target=run, args=(f,)) for f in (plan, notes, walk, phone)]; [(t.start(), time.sleep(1.5)) for t in ts]; [t.join() for t in ts]
print(len(good), 'passed'); print('\n'.join('FAILED ' + x for x in bad)); sys.exit(bool(bad))
