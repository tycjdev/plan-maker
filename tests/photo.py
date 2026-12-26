"""Takes both first photos of a house through the app, as a person would: photo.py <folder>. Needs Blender. About a minute and a half."""
import sys, time, urllib.request
from playwright.sync_api import sync_playwright
out = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); g = b.new_page(viewport={'width': 1700, 'height': 960}); g.on('pageerror', lambda e: print('ERR', e)); g.goto('http://127.0.0.1:8170/#plot=20x24&beds=3&baths=2&floors=1&rooms=1.18&look=modern&plan=2'); g.wait_for_function('window.planMaker?.S.plans.length'); g.wait_for_timeout(1800)
    g.click('#work [data-k=power]'); g.wait_for_timeout(900); g.screenshot(path=f'{out}/p-power.png'); g.click('#work [data-k=structure]'); g.wait_for_timeout(500); g.screenshot(path=f'{out}/p-frame.png'); g.click('#work [data-k=rooms]')
    for i, n in ((1, 'living'), (2, 'street')):
        g.evaluate(f"planMaker.select({{k:'cam',id:{i}}})"); g.click('#panel [data-do=through]'); g.wait_for_timeout(400)
        g.evaluate("(()=>{const s=document.querySelector('#stage');s.style.cssText='position:fixed;inset:0;width:1536px;height:960px;z-index:99'})()"); g.wait_for_timeout(500); g.locator('#stage canvas').screenshot(path=f'{out}/{n}-before.png'); g.evaluate("document.querySelector('#stage').style.cssText=''"); g.wait_for_timeout(300)
        t = time.time(); g.click('#foot [data-shoot]'); g.wait_for_timeout(4000); i == 1 and g.screenshot(path=f'{out}/p-wait.png'); g.wait_for_selector('#photo a[download]', timeout=170000); print(n, g.inner_text('#photo p'), round(time.time() - t), 's'); urllib.request.urlretrieve(g.eval_on_selector('#photo img', 'i=>i.src'), f'{out}/{n}-after.jpg'); i == 1 and g.screenshot(path=f'{out}/p-done.png'); g.click('#shut')
    g.click('#work [data-k=photos]'); g.wait_for_timeout(800); print('photos listed', g.locator('.gallery button').count()); b.close()
