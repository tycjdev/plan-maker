"""Opens the app, runs small steps, saves pictures: shot.py <folder>"""
import sys
from playwright.sync_api import sync_playwright
out = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); g = b.new_page(viewport={'width': 1700, 'height': 960}); g.on('pageerror', lambda e: print('ERR', e)); g.on('console', lambda m: print('CON', m.text) if m.type == 'error' else None)
    g.goto('http://127.0.0.1:8170/#plot=20x24&beds=3&baths=2&floors=1&rooms=1.18&look=modern&plan=2'); g.wait_for_function('window.planMaker?.S.plans.length'); g.wait_for_timeout(3500); g.screenshot(path=f'{out}/a1.png')
    g.click('#work [data-k=structure]'); g.wait_for_timeout(500); g.screenshot(path=f'{out}/a2.png'); g.click('#work [data-k=plumbing]'); g.wait_for_timeout(500); g.screenshot(path=f'{out}/a3.png'); g.click('#work [data-k=power]'); g.wait_for_timeout(500); g.screenshot(path=f'{out}/a4.png')
    g.click('#work [data-k=rooms]'); g.click('#looks [data-k=section]'); g.wait_for_timeout(1500); g.screenshot(path=f'{out}/a5.png'); g.click('#looks [data-k=photo]'); g.wait_for_timeout(500); g.screenshot(path=f'{out}/a6.png'); b.close()
