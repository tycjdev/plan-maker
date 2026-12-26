"""Downloads the chosen Poly Haven items (all CC0), checks every file, and writes ASSETS.md. `--plan` only adds up the size."""
import hashlib, json, sys, urllib.request as u
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
HERE = Path(__file__).parent; OUT = HERE / 'assets'; CAP = 2_000_000_000; HOSTS = ('https://dl.polyhaven.org/', 'https://dl.polyhaven.com/')
MODELS = dict.fromkeys('throw_pillows_01 planter_box_02 modern_arm_chair_01 mid_century_lounge_chair modern_coffee_table_01 side_table_01 modern_wooden_cabinet wooden_table_02 steel_frame_shelves_01 modern_ceiling_lamp_01 potted_plant_01 potted_plant_02 potted_plant_04 anthurium_botany_01 pachira_aquatica_01 decorative_book_set_01 ceramic_vase_01 ceramic_vase_02 ceramic_vase_04 wicker_basket_01 wooden_bowl_01 outdoor_table_chair_set_01'.split(), '2k') | dict.fromkeys('jacaranda_tree island_tree_01 tree_small_02 searsia_lucida shrub_04 grass_medium_01 grass_bermuda_01 periwinkle_plant fern_02'.split(), '1k')
TEXTURES = 'laminate_floor_02 wood_floor raw_plank_wall wooden_planks synthetic_wood painted_plaster_wall beige_wall_001 plastered_wall asphalt_02 concrete_floor_worn_001 gravel_concrete floor_tiles_02 leafy_grass concrete_wall_001 wood_table marble_01 rough_linen poly_wool_herringbone velour_velvet cotton_jersey dirty_carpet wool_boucle knitted_fleece wood_floor_deck'.split()
HDRIS = {'kloofendal_48d_partly_cloudy_puresky': '4k', 'evening_road_01_puresky': '4k'}
def get(url): return u.urlopen(u.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=90).read()
def files(i): return json.loads(get(f'https://api.polyhaven.com/files/{i}'))
def jobs(kind, i):
    f = files(i); out = []; safe = lambda p: (OUT / i / p) if '..' not in p and ':' not in p and not p.startswith(('/', '\\')) else sys.exit('bad path ' + p)
    if kind == 'model': b = f['blend'].get(MODELS[i]) or next(iter(f['blend'].values())); b = b['blend']; out = [(safe(f'{i}.blend'), b)] + [(safe(p), x) for p, x in b.get('include', {}).items()]
    elif kind == 'hdri': b = f['hdri'][HDRIS[i]]['exr' if 'exr' in f['hdri'][HDRIS[i]] else 'hdr']; out = [(safe(i + '.' + b['url'].rsplit('.', 1)[1]), b)]
    else:
        for name, short in (('Diffuse', 'diff'), ('Rough', 'rough'), ('nor_gl', 'nor'), ('Displacement', 'disp')):
            if name in f: b = f[name]['2k']; b = b.get('jpg') or b.get('png'); out.append((safe(short + '.' + b['url'].rsplit('.', 1)[1]), b))
    return i, out
def one(j):
    p, b = j
    if p.exists() and hashlib.md5(p.read_bytes()).hexdigest() == b['md5']: return 0
    if not b['url'].startswith(HOSTS): sys.exit('unexpected host ' + b['url'])
    d = get(b['url'])
    if hashlib.md5(d).hexdigest() != b['md5']: raise ValueError('damaged file ' + b['url'])
    p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(d); return len(d)
if __name__ == '__main__':
    def listing(t): # what the library has, kept in render/cache after the first time
        p = HERE / f'cache/{t}.json'
        if not p.exists(): p.parent.mkdir(exist_ok=True); p.write_bytes(get(f'https://api.polyhaven.com/assets?type={t}'))
        return json.loads(p.read_text('utf8'))
    known = {i for t in ('models', 'textures', 'hdris') for i in listing(t)}; want = [('model', i) for i in MODELS] + [('texture', i) for i in TEXTURES] + [('hdri', i) for i in HDRIS]
    print('not in the library:', [i for _, i in want if i not in known]); want = [w for w in want if w[1] in known]
    with ThreadPoolExecutor(8) as p: all_ = list(p.map(lambda w: jobs(*w), want))
    size = {i: sum(b['size'] for _, b in j) for i, j in all_}; total = sum(size.values()); print('total MB', total // 1_000_000, {i: s // 1_000_000 for i, s in sorted(size.items(), key=lambda x: -x[1])[:14]})
    if total > CAP: sys.exit('over the limit')
    if '--plan' not in sys.argv:
        with ThreadPoolExecutor(8) as p: print('downloaded MB', sum(p.map(one, [x for _, j in all_ for x in j])) // 1_000_000)
        (HERE / 'ASSETS.md').write_text('# Items used in the renders\n\nAll from Poly Haven, all CC0: free to use in paid work, no credit needed. https://polyhaven.com/license\n\n' + '\n'.join(f'- [{i}](https://polyhaven.com/a/{i}) ({k})' for k, i in want) + '\n', 'utf8')
