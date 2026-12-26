"""Turns saved pages into pictures: look.py <folder> <out.png> name-page name-page ..."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
d, out, *names = sys.argv[1:]; font = (Path(__file__).parent.parent / 'fonts').as_uri()
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome'); g = b.new_page(viewport={'width': 1900, 'height': 1350}); f = Path(d) / f'_v{Path(out).stem}.html'
    f.write_text(f"<style>@font-face{{font-family:Poppins;src:url({font}/Poppins-400-s.woff2)}}@font-face{{font-family:Poppins;font-weight:600;src:url({font}/Poppins-600-s.woff2)}}body{{margin:0;background:#999;display:grid;gap:8px;grid-template-columns:repeat({2 if len(names) > 1 else 1},1fr)}}svg{{width:100%}}</style>" + ''.join((Path(d) / f'{n}.svg').read_text('utf8') for n in names), 'utf8'); g.goto(f.as_uri()); g.wait_for_timeout(300); g.screenshot(path=out, full_page=True); b.close()
