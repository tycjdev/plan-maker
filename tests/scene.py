"""Writes the file a photo is made from, without making the photo: scene.py <out.json> <camera 0..> '#plot=...'"""
import json, sys
from playwright.sync_api import sync_playwright
out, n, link = sys.argv[1], int(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else '#plot=20x24&beds=3&baths=2&floors=1&rooms=1.18&look=modern&plan=2'
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); g = b.new_page(viewport={'width': 1700, 'height': 960}); g.on('pageerror', lambda e: print('ERR', e)); g.on('requestfailed', lambda r: print('FAILED', r.url, r.failure)); g.on('console', lambda m: m.type == 'error' and print('CON', m.text)); g.set_default_timeout(15000); g.goto('http://127.0.0.1:8170/' + link); g.wait_for_function('window.planMaker?.S.plans.length'); g.wait_for_timeout(1800)
    r = g.evaluate("async (n) => { const m = await import('/js/photo.js'), P = window.planMaker, p = P.plan(); return m.scenery({ stage: P.stage, plan: p, cam: p.cams[n], theme: P.S.theme, name: 'test', hour: 15.5, fine: true }); }", n); open(out, 'w').write(json.dumps(r)); b.close()
