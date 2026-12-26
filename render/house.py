"""Rebuilds a house from Plan Maker with real materials and takes one photo.
blender -b --factory-startup -Y -P house.py -- scene.json photo.jpg [--quick]"""
import base64, json, math, random, re, sys
from array import array
from pathlib import Path
import bmesh, bpy
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
D = json.loads(Path(args[0]).read_text('utf-8')); OUT = args[1]; QUICK = '--quick' in args
LIB = Path(__file__).resolve().parent / 'assets'
FL, UP, HI = .3, 2.95, 2.7
OX, OZ = D['origin']; PLOT, HOUSE, CAM = D['plot'], D['house'], D['cam']
rnd = random.Random(7); OUTSIDE = bool(CAM.get('out'))
step = lambda n, t: print(f'STEP {n} {t}', flush=True)
step(6, 'Building the house…')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; root = scene.collection
P = lambda x, y, z=0: Vector((x + OX, -(y + OZ), z))  # plan meters to Blender


# ---- materials
mats = {}
rgb = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4))) + (1,)


def mat(name, color='#cccccc', rough=.6, metal=0, tex=None, size=2., tint=0., bump=.25, turn=0, soft=.004, gain=None, coat=0, sheen=0, emit=0):
    """One material. tex: a texture folder, size: how many meters one picture covers, tint: how much of color to mix in."""
    if name in mats: return mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(color); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = .4
    if emit: b.inputs['Emission Color'].default_value = rgb(color); b.inputs['Emission Strength'].default_value = emit
    edge = None
    if soft: edge = N.new('ShaderNodeBevel'); edge.samples = 4; edge.inputs['Radius'].default_value = soft; L.new(edge.outputs[0], b.inputs['Normal'])
    if tex and (LIB / tex).exists():
        co, mp = N.new('ShaderNodeTexCoord'), N.new('ShaderNodeMapping'); L.new(co.outputs['Object'], mp.inputs[0]); mp.inputs['Scale'].default_value = (1 / size,) * 3; mp.inputs['Rotation'].default_value = tuple(math.radians(a) for a in (turn if isinstance(turn, tuple) else (0, 0, turn)))
        def pic(kind, data):
            t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(str(LIB / tex / f'{kind}.jpg'), check_existing=True); t.projection = 'BOX'; t.projection_blend = .15; L.new(mp.outputs[0], t.inputs[0])
            if data: t.image.colorspace_settings.name = 'Non-Color'
            return t.outputs[0]
        c = pic('diff', False)
        if gain: h = N.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = gain[0]; h.inputs['Value'].default_value = gain[1]; L.new(c, h.inputs['Color']); c = h.outputs[0]
        if tint: x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs['Factor'].default_value = tint; L.new(c, x.inputs['A']); x.inputs['B'].default_value = rgb(color); c = x.outputs['Result']
        L.new(c, b.inputs['Base Color']); r = N.new('ShaderNodeMath'); r.operation = 'MULTIPLY'; r.inputs[1].default_value = rough * 1.6; r.use_clamp = True; L.new(pic('rough', True), r.inputs[0]); L.new(r.outputs[0], b.inputs['Roughness'])
        if bump: q = N.new('ShaderNodeBump'); q.inputs['Strength'].default_value = bump; q.inputs['Distance'].default_value = .012; L.new(pic('disp', True), q.inputs['Height']); L.new(q.outputs[0], b.inputs['Normal']); edge and L.new(edge.outputs[0], q.inputs['Normal'])
    mats[name] = m; return m


def glass(name='glass', color='#eef6f5', shine=1.):
    """Window glass: light passes straight through, the surface still reflects."""
    if name in mats: return mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); o, x, t, g, f = N.new('ShaderNodeOutputMaterial'), N.new('ShaderNodeMixShader'), N.new('ShaderNodeBsdfTransparent'), N.new('ShaderNodeBsdfGlossy'), N.new('ShaderNodeFresnel')
    t.inputs[0].default_value = rgb(color)
    if name == 'glass' and not OUTSIDE:  # the garden is far brighter than a room; the camera sees it through a filter, as in real photos
        p, q = N.new('ShaderNodeLightPath'), N.new('ShaderNodeMix'); q.data_type = 'RGBA'; q.inputs['A'].default_value = rgb(color); q.inputs['B'].default_value = (.6, .605, .61, 1); L.new(p.outputs['Is Camera Ray'], q.inputs['Factor']); L.new(q.outputs['Result'], t.inputs[0])
    g.inputs['Roughness'].default_value = .01; f.inputs[0].default_value = 1.5 * shine; geo, one = N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeMix'); L.new(geo.outputs['Backfacing'], one.inputs['Factor']); L.new(f.outputs[0], one.inputs[2]); one.inputs[3].default_value = 0; L.new(one.outputs[0], x.inputs[0]); L.new(t.outputs[0], x.inputs[1]); L.new(g.outputs[0], x.inputs[2]); L.new(x.outputs[0], o.inputs[0]); mats[name] = m; return m


def cloth(color, tex='rough_linen', size=.7, name=None):
    return mat(name or f'cloth{color}{tex}', color, .75, tex=tex, size=size, tint=.72, bump=.45, sheen=.15, soft=0)


OAK = lambda: mat('oak', '#b48a5c', .42, tex='wood_table', size=1.3, tint=.25, bump=.06)
DARK = lambda: mat('dark', '#202327', .38)
WHITE = lambda: mat('whitepaint', '#f0efeb', .35)
CERAMIC = lambda: mat('ceramic', '#f7f7f5', .08, coat=.5, soft=0)
STEEL = lambda: mat('steel', '#c3c6c8', .24, metal=1)
STONE = lambda: mat('stonetop', '#eeece7', .14, tex='marble_01', size=1.6, tint=.45, bump=0)
FLOOR = {'oak': ('laminate_floor_02', 2.2, '#c9a274', .15), 'walnut': ('wood_floor', 2., '#6d452b', .5), 'gray': ('laminate_floor_02', 2.2, '#a09a92', .6)}


def surface(name, color):
    """The app's own material names, turned into real surfaces."""
    if name == 'glass': return glass()
    if name == 'w1': return mat(name, '#f2f0ea', .8, tex='painted_plaster_wall', size=2.5, tint=.7, bump=.35)
    if name == 'w2': return siding(name, '#f3f2ec')
    if name == 'a2': return siding(name, '#e6e3da')
    if name == 'w3': return mat(name, '#ecd9b9', .85, tex='beige_wall_001', size=2.5, tint=.6, bump=.5)
    if name == 'a1': return mat(name, '#a2683a', .55, tex='raw_plank_wall', size=2.2, tint=.45, bump=.7, gain=(1.05, 1.1), turn=(0, 90, 0))
    if name == 'a3': return mat(name, '#cdb996', .9, tex='concrete_wall_001', size=1.8, tint=.55, bump=.8)
    if name in ('f1', 'f2') or name in ('floak', 'flwalnut', 'flgray'):
        t, s, c, k = FLOOR[{'f1': 'oak', 'f2': 'walnut'}.get(name, name[2:])]; return mat(name, c if name != 'f2' else '#8f6340', .3, tex=t, size=s, tint=k, bump=.12, soft=0)
    if name in ('f3', 'd3', 'flclay'): return mat(name, '#bd7f55', .35, tex='floor_tiles_02', size=2., tint=.7, bump=.4, soft=0)
    if name == 'flstone': return mat(name, '#4d5257', .3, tex='floor_tiles_02', size=2.4, tint=.8, bump=.3, soft=0)
    if name in ('wet', 'fltile'): return mat(name, '#dfe3e2', .18, tex='floor_tiles_02', size=2., tint=.75, bump=.3, soft=0)
    if name in ('d1', 'd2'): return mat(name, '#8a7058' if name == 'd1' else '#8b7a68', .55, tex='wood_floor_deck', size=2., tint=.6, bump=.6)
    if name == 'r1': return mat(name, '#54585c', .85, tex='gravel_concrete', size=2., tint=.4, bump=.5)
    if name == 'r2': return seams(name, '#2f353a')
    if name == 'r3': return tiles(name, '#a8502c')
    if name.startswith('under'): return mat(name, color, .5, tex='synthetic_wood' if 'modern' in name else None, size=1.6, tint=.35, bump=.3)
    if name in ('in', 'ceil', 'slab') or name.startswith('paint'): return mat(name, {'in': '#f0ede6', 'ceil': '#f6f5f1', 'slab': '#f2f0ea'}.get(name, color), .85, tex='plastered_wall', size=2., tint=.93, bump=.06, soft=.003)
    if name in ('stone', 'base'): return mat(name, '#b9b5ac', .75, tex='concrete_floor_worn_001', size=2.2, tint=.4, bump=.4, soft=.008)
    if name == 'drive': return mat(name, '#aaa79f', .8, tex='concrete_floor_worn_001', size=3, tint=.4, bump=.3)
    if name == 'pv': return mat(name, '#0d1a33', .08, .2, coat=1)
    if name == 'idoor': return mat(name, '#ece8df', .4)
    if name.startswith('dr'): return mat(name, color, .4, tex='wood_table', size=1.4, tint=.55, bump=.15) if 'modern' in name else mat(name, color, .45)
    if name == 'car': return mat(name, '#aeb6bd', .18, .6, coat=1, soft=0)
    if name == 'carglass': return mat(name, '#0b0e12', .03, soft=0)
    if name == 'teak': return mat(name, '#8f6a47', .5, tex='synthetic_wood', size=1.2, tint=.3)
    if name.startswith('fr') or name.startswith('po') or name.startswith('tr'): return mat(name, color, .4)
    return mat(name, color, .6)


def lines(name, color, make, rough, metal=0):
    m = mat(name, color, rough, metal); N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; g, s = N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Position'], s.inputs[0]); n = N.new('ShaderNodeBump'); n.inputs['Distance'].default_value = .03; n.inputs['Strength'].default_value = 1; h = make(N, L, s, g); L.new(h, n.inputs['Height']); e = N['Bevel'] if 'Bevel' in N else None; e and L.new(e.outputs[0], n.inputs['Normal']); L.new(n.outputs[0], b.inputs['Normal']); return m


def math_(N, L, op, a, b=None):
    x = N.new('ShaderNodeMath'); x.operation = op
    for i, v in enumerate((a, b)):
        if v is not None: L.new(v, x.inputs[i]) if hasattr(v, 'links') else setattr(x.inputs[i], 'default_value', v)
    return x.outputs[0]


siding = lambda n, c: lines(n, c, lambda N, L, s, g: math_(N, L, 'FRACT', math_(N, L, 'MULTIPLY', s.outputs['Z'], -1 / .16)), .5)
def seams(n, c):
    long = HOUSE['w'] >= HOUSE['h']; return lines(n, c, lambda N, L, s, g: math_(N, L, 'GREATER_THAN', math_(N, L, 'FRACT', math_(N, L, 'MULTIPLY', s.outputs['X' if long else 'Y'], 1 / .42)), .93), .35, .6)
def tiles(n, c):
    def make(N, L, s, g):
        q = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['True Normal'], q.inputs[0]); side = math_(N, L, 'GREATER_THAN', math_(N, L, 'ABSOLUTE', q.outputs['X']), math_(N, L, 'ABSOLUTE', q.outputs['Y'])); x = N.new('ShaderNodeMix'); L.new(side, x.inputs['Factor']); L.new(s.outputs['X'], x.inputs[2]); L.new(s.outputs['Y'], x.inputs[3])
        w = math_(N, L, 'ABSOLUTE', math_(N, L, 'SINE', math_(N, L, 'MULTIPLY', x.outputs[0], math.pi / .26))); return math_(N, L, 'ADD', math_(N, L, 'MULTIPLY', w, 1.6), math_(N, L, 'FRACT', math_(N, L, 'MULTIPLY', s.outputs['Z'], -1 / .15)))
    m = lines(n, c, make, .75); N, L = m.node_tree.nodes, m.node_tree.links; t, r = N.new('ShaderNodeTexNoise'), N.new('ShaderNodeValToRGB'); t.inputs['Scale'].default_value = 3.5; r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = rgb('#6e2c17'), rgb('#a9552f'); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .3, .7; co = N.new('ShaderNodeTexCoord'); L.new(co.outputs['Object'], t.inputs['Vector']); L.new(t.outputs[0], r.inputs[0]); L.new(r.outputs[0], N['Principled BSDF'].inputs['Base Color']); return m


# ---- shapes
def add(name, verts, faces, m, where=None, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.materials.append(m); o = bpy.data.objects.new(name, me); root.objects.link(o)
    if smooth: me.shade_smooth()
    if where is not None: o.matrix_world = where
    return o


def box(at, m, x0, x1, y0, y1, z0, z1, r=.004, turn=0):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); s = Vector((x1 - x0, y1 - y0, z1 - z0)); bmesh.ops.scale(b, vec=s, verts=b.verts); r = min(r, min(s) * .45)
    if r > .001: bmesh.ops.bevel(b, geom=b.edges, offset=r, segments=3 if r > .008 else 2, profile=.5, affect='EDGES')
    me = bpy.data.meshes.new('box'); b.to_mesh(me); b.free(); me.materials.append(m); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(50)); o = bpy.data.objects.new('box', me); root.objects.link(o); o.matrix_world = at @ Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ Matrix.Rotation(turn, 4, 'Z'); return o


def soft(at, m, c, s, puff=.12, power=5, tilt=0, n=22, crease=.004):
    """A cushion: a box with round edges that swells in the middle."""
    b = bmesh.new(); bmesh.ops.create_cube(b, size=2); bmesh.ops.subdivide_edges(b, edges=b.edges, cuts=n, use_grid_fill=True); seed = rnd.random() * 9
    for v in b.verts:
        x, y, z = v.co; k = (abs(x) ** power + abs(y) ** power + abs(z) ** power) ** (-1 / power); x, y, z = x * k, y * k, z * k; f = (1 - x * x) * (1 - y * y); w = math.sin(x * 5 + seed) * math.sin(y * 4 + seed * 2) * crease
        v.co = (x * s[0] / 2, y * s[1] / 2, z * s[2] / 2 * (1 - puff + 2 * puff * f) + w)
    me = bpy.data.meshes.new('soft'); b.to_mesh(me); b.free(); me.materials.append(m); me.shade_smooth(); o = bpy.data.objects.new('soft', me); root.objects.link(o); o.matrix_world = at @ Matrix.Translation(c) @ (tilt if isinstance(tilt, Matrix) else Matrix.Rotation(tilt, 4, 'X')); return o


def rod(at, m, a, b, r, r2=None, sides=20):
    a, b = Vector(a), Vector(b); d = b - a; q = bmesh.new(); bmesh.ops.create_cone(q, cap_ends=True, segments=sides, radius1=r, radius2=r2 if r2 is not None else r, depth=d.length); me = bpy.data.meshes.new('rod'); q.to_mesh(me); q.free(); me.materials.append(m); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(50)); o = bpy.data.objects.new('rod', me); root.objects.link(o); o.matrix_world = at @ Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); return o


def lathe(at, m, prof, sx=1, sy=1, n=40):
    v = [(r * math.cos(a) * sx, r * math.sin(a) * sy, z) for r, z in prof for a in (2 * math.pi * i / n for i in range(n))]; f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)]; return add('lathe', v, f, m, at, True)


groups = {}
def model(name, want=None, skip=(), center=False):
    """Loads a ready-made model once. want: only parts whose name matches."""
    key = f'{name}{want}'
    if key in groups: return groups[key]
    path = str(LIB / name / f'{name}.blend')
    with bpy.data.libraries.load(path, link=False) as (src, dst): dst.objects = [n for n in src.objects if (not want or re.search(want, n)) and not any(s in n for s in skip)]
    g = bpy.data.collections.new(key); lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in dst.objects:
        if o is None: continue
        o.hide_render = o.hide_viewport = False
        if o.type == 'MESH':
            g.objects.link(o)
            for c in o.bound_box: p = o.matrix_basis @ Vector(c); lo, hi = Vector(map(min, lo, p)), Vector(map(max, hi, p))
    if center: g.instance_offset = ((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, max(lo.z, 0) if lo.z > .05 else 0)
    g['size'] = tuple(hi - lo); 
    if name.startswith('grass'):  # fresh green instead of late summer
        for m in {s.material for o in g.objects for s in o.material_slots if s.material}:
            t = m.node_tree; p = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None); l = p and p.inputs['Base Color'].links
            if l: h = t.nodes.new('ShaderNodeHueSaturation'); h.inputs['Value'].default_value = 2.3; h.inputs['Hue'].default_value = .515; h.inputs['Saturation'].default_value = 1.05; o = l[0].from_socket; t.links.new(o, h.inputs['Color']); t.links.new(h.outputs[0], p.inputs['Base Color'])
    groups[key] = g; return g


def put(g, at, scale=1):
    o = bpy.data.objects.new(g.name, None); o.instance_type = 'COLLECTION'; o.instance_collection = g; root.objects.link(o); o.matrix_world = at @ (Matrix.Diagonal((*scale, 1)) if isinstance(scale, tuple) else Matrix.Scale(scale, 4)); return o


T, Rz = Matrix.Translation, lambda a: Matrix.Rotation(a, 4, 'Z')


# ---- the house itself, exactly the shapes of the app
for i, q in enumerate(D['meshes']):
    a = array('f'); a.frombytes(base64.b64decode(q['p'])); n = len(a) // 3
    if q['name'] in ('seat', 'teak'): continue
    v = [(a[k], -a[k + 2], a[k + 1]) for k in range(0, len(a), 3)]
    if q['name'] in ('car', 'carglass', 'tire'): o = add(q['name'], v, [(k, k + 1, k + 2) for k in range(0, n, 3)], surface(q['name'], q['color'])); continue
    o = add(q['name'], v, [(k, k + 1, k + 2) for k in range(0, n, 3)], surface(q['name'], q['color'])); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.0002); b.to_mesh(o.data); b.free()
    if q['name'] == 'glass': o.visible_shadow = False


# ---- inside: each piece stands with its back at y = 0 and looks toward -y
def frame(i):
    side = i['side']; v = side in ('left', 'right'); L, W = (i['h'], i['w']) if v else (i['w'], i['h']); z = FL + i['floor'] * UP; x, y, w, h = i['x'], i['y'], i['w'], i['h']
    at, a = {'left': ((x, y + h / 2), math.pi / 2), 'right': ((x + w, y + h / 2), -math.pi / 2), 'street': ((x + w / 2, y + h), math.pi)}.get(side, ((x + w / 2, y), 0)); return T(P(*at, z)) @ Rz(a), L, W, -1 if side in ('left', 'street') else 1


def cabinet(M, m, x0, x1, d, z0, z1, n, handle=True, drawers=False):
    box(M, m, x0, x1, -d + .02, 0, z0, z1, .002); w = (x1 - x0) / n
    for k in range(n):
        a, b = x0 + k * w + .0015, x0 + (k + 1) * w - .0015; rows = [(z0, z1)] if not (drawers and k % 3 == 1) else [(z0, z0 + (z1 - z0) * .4), (z0 + (z1 - z0) * .4 + .003, z0 + (z1 - z0) * .75), (z0 + (z1 - z0) * .75 + .003, z1)]
        for p, q in rows:
            box(M, m, a, b, -d, -d + .019, p, q, .002)
            if handle: box(M, DARK(), a + .04, b - .04, -d - .018, -d - .008, q - .045, q - .035, .002) if q - p < 1 else box(M, DARK(), (b if k % 2 == 0 else a) - .05 * (1 if k % 2 == 0 else -1) - .005, (b if k % 2 == 0 else a) - .05 * (1 if k % 2 == 0 else -1) + .005, -d - .02, -d - .008, 1, 1.35, .002)


def books(M, x, y, z, n=4, turn=0):
    zz = z
    for k in range(n): h = rnd.uniform(.018, .035); box(M, mat(f'book{k}', ['#e8e2d5', '#4c6470', '#b8895c', '#2b2f35'][k % 4], .6), x - .12 + k * .006, x + .12 - k * .008, y - .085, y + .085, zz, zz + h, .002, turn + rnd.uniform(-.12, .12)); zz += h
    return zz


def lamp(M, x, y, z):
    lathe(M @ T((x, y, z)), mat('lampfoot', '#d8d2c6', .35), [(.0, 0), (.06, 0), (.065, .02), (.045, .08), (.03, .16), (.012, .2), (.012, .27)]); lathe(M @ T((x, y, z)), mat('shade', '#f3ead8', .8, emit=.6), [(.13, .24), (.1, .42)]); light(M @ Vector((x, y, z + .33)), 4, '#ffd6a0', .06)


def light(at, watts, color, r):
    l = bpy.data.lights.new('l', 'POINT'); l.energy = watts; l.color = rgb(color)[:3]; l.shadow_soft_size = r; o = bpy.data.objects.new('l', l); root.objects.link(o); o.location = at; return o


def chair(M):
    w, c = mat('chairwood', '#3a2c22', .4, tex='wood_table', size=.8, tint=.75, bump=.05), cloth('#cfc6b6', 'wool_boucle', .5)
    for x, y, tx, ty in ((-.2, .02, -.23, .05), (.2, .02, .23, .05), (-.2, -.38, -.23, -.41), (.2, -.38, .23, -.41)): rod(M, w, (x, y, .43), (tx, ty, 0), .016, .011, 14)
    soft(M, c, (0, -.18, .46), (.47, .46, .07), .12, 6, crease=0); arc = []
    for z in (.62, .84):
        for k in range(13): a = math.radians(-62 + k * 124 / 12); arc.append((math.sin(a) * .25, .03 + (math.cos(a) - 1) * .2 + (z - .62) * .18, z))
    f = [(k, k + 1, k + 14, k + 13) for k in range(12)]; o = add('back', arc, f, c, M, True); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .035; s.offset = 0; b = o.modifiers.new('b', 'BEVEL'); b.width = .014; b.segments = 3
    for x in (-.17, .17): rod(M, w, (x, .0, .43), (x, .045, .66), .013, None, 12)


def item(i):
    t = i['t']; M, L, W, s = frame(i); c = i['color']; U = lambda u: (u - L / 2) * s
    if t == 'sofa':
        m = cloth(c or '#8b9a9e', 'poly_wool_herringbone', .45); n = 3 if L > 2.3 else 2; arm = .17; inner = (L - 2 * arm) / n
        box(M, DARK(), -L / 2 + .08, L / 2 - .08, -W + .08, -.06, .03, .1, .01); soft(M, m, (0, -W / 2, .2), (L, W, .2), .01, 16, crease=0); soft(M, m, (0, -.1, .43), (L - .02, .2, .56), .02, 12, crease=0)
        for e in (-1, 1): soft(M, m, (e * (L / 2 - arm / 2), -W / 2, .36), (arm, W, .48), .02, 12, crease=0)
        for k in range(n): x = -L / 2 + arm + inner * (k + .5); soft(M, m, (x, -W / 2 - .09, .385), (inner - .008, W - .2, .19), .09, 7); soft(M, m, (x, -.27, .62), (inner - .012, .42, .2), .14, 5, math.radians(-76))
        for x, q, a in ((-L / 2 + arm + .24, '#e9e2d4', .16), (L / 2 - arm - .25, '#b9714a', -.2), (L / 2 - arm - .58, '#d9cdb9', .08)): soft(M, cloth(q, 'rough_linen', .5), (x, -.42, .69), (.44, .44, .15), .3, 4, Rz(a) @ Matrix.Rotation(math.radians(-70), 4, 'X'))
    elif t == 'chair': put(model('mid_century_lounge_chair', center=True), M @ T((0, -W / 2, 0)) @ Rz(.0), min(1, (max(L, W) + .12) / 1.))
    elif t == 'coffee':
        a = 0 if i['w'] >= i['h'] else math.pi / 2; C = T(P(i['x'] + i['w'] / 2, i['y'] + i['h'] / 2, FL + i['floor'] * UP)) @ Rz(a); q = max(i['w'], i['h']) / 1.2; put(model('modern_coffee_table_01'), C, (q, min(i['w'], i['h']) / .6, 1)); z = books(C, -.18, .03, .392, 3, .2); put(model('wooden_bowl_01'), C @ T((.24, -.03, .392)), .8); put(model('ceramic_vase_04'), C @ T((-.42, -.08, .392)), .55)
    elif t == 'rug':
        C = P(i['x'], i['y'], FL + i['floor'] * UP); w, h, n = i['w'], i['h'], 60; v = [(x * w / n, -y * h / n, .012 + rnd.uniform(-.0012, .0012)) for y in range(n + 1) for x in range(n + 1)]; o = add('rug', v, [(y * (n + 1) + x, (y + 1) * (n + 1) + x, (y + 1) * (n + 1) + x + 1, y * (n + 1) + x + 1) for y in range(n) for x in range(n)], cloth('#d8cfbf', 'wool_boucle', .6), T(C), True); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .012
    elif t == 'tv':
        put(model('modern_wooden_cabinet'), M @ T((0, -.27, 0)), (L / 2.44, min(1, (W + .06) / .52), .8)); box(M, DARK(), -min(L, 1.5) / 2, min(L, 1.5) / 2, -.075, -.035, .72, .72 + min(L, 1.5) * .565, .006); box(M, mat('screen', '#07090b', .06, soft=0), -min(L, 1.5) / 2 + .008, min(L, 1.5) / 2 - .008, -.0765, -.074, .729, .711 + min(L, 1.5) * .565, 0)
        put(model('ceramic_vase_01'), M @ T((L / 2 - .16, -.2, .545)), .75); books(M, -L / 2 + .2, -.22, .545, 3)
    elif t == 'plant':
        k = max(.8, min(1.15, i['w'] / .43)); C = T(P(i['x'] + i['w'] / 2, i['y'] + i['h'] / 2, FL + i['floor'] * UP)) @ Rz(rnd.random() * 6); put(model('potted_plant_01'), C, k)
    elif t == 'table':
        z = FL + i['floor'] * UP; a = 0 if i['w'] >= i['h'] else math.pi / 2; C = T(P(i['x'] + i['w'] / 2, i['y'] + i['h'] / 2, z)) @ Rz(a); l, w = max(i['w'], i['h']), min(i['w'], i['h']); box(C, OAK(), -l / 2, l / 2, -w / 2, w / 2, .715, .75, .008)
        for x in (-1, 1):
            for y in (-1, 1): rod(C, DARK(), (x * (l / 2 - .22), y * (w / 2 - .16), .715), (x * (l / 2 - .1), y * (w / 2 - .07), 0), .022, .015)
        n = 3 if l > 1.7 else 2
        for k in range(n):
            for e in (-1, 1): chair(C @ T(((k + .5) / n * l - l / 2, e * (w / 2 + .13), 0)) @ Rz((0 if e > 0 else math.pi) + rnd.uniform(-.06, .06)))
        put(model('wooden_bowl_01'), C @ T((-.12, .02, .75)), 1.1); put(model('ceramic_vase_02'), C @ T((.22, .03, .75)), .9)
        top = z + HI; put(model('modern_ceiling_lamp_01'), T(C.translation + Vector((0, 0, top - z - 1.17)))); light(C.translation + Vector((0, 0, 1.62)), 9, '#ffd9a8', .1)
    elif t == 'bed':
        b = cloth(c or '#8d9a92', 'rough_linen', .7); box(M, OAK(), -L / 2, L / 2, -W, -.05, .12, .3, .01); soft(M, b, (0, -.05, .62), (L + .06, .1, .98), .02, 14, crease=0); soft(M, cloth('#f4f2ec', 'cotton_jersey', .5), (0, -W / 2 - .03, .42), (L - .04, W - .14, .26), .02, 12, crease=0)
        soft(M, cloth('#f3efe6', 'cotton_jersey', .5), (0, -W * .62, .52), (L + .07, W * .74, .16), .06, 9, n=40, crease=.012); soft(M, b, (0, -W + .38, .575), (L + .09, .55, .11), .04, 9, n=34, crease=.008)
        for e in ((-1, 1) if L > 1.5 else (0,)): w = min(.7, L / (2 if e else 1) - .08); soft(M, cloth('#fbfaf6', 'cotton_jersey', .5), (e * L / 4, -.3, .64), (w, .44, .17), .3, 4, .35); soft(M, cloth('#d6cbb8', 'rough_linen', .5), (e * L / 4, -.46, .68), (w * .72, .38, .15), .3, 4, .75)
        for x in (-1, 1):
            for y in (.12, W - .08): box(M, DARK(), x * (L / 2 - .08) - .02, x * (L / 2 - .08) + .02, -y - .02, -y + .02, 0, .12)
    elif t == 'night': cabinet(M, OAK(), -L / 2, L / 2, W, .1, .5, 1); lamp(M, 0, -W / 2, .5)
    elif t == 'wardrobe': cabinet(M, mat('wardrobe', c or '#e9e5dc', .4), -L / 2, L / 2, W, .06, 2.3, max(2, round(L / .5)))
    elif t == 'desk':
        box(M, OAK(), -L / 2, L / 2, -W, 0, .715, .745, .005)
        for x in (-1, 1):
            for y in (.05, W - .05): box(M, DARK(), x * (L / 2 - .05) - .015, x * (L / 2 - .05) + .015, -y - .015, -y + .015, 0, .715)
        box(M, DARK(), -.3, .3, -.16, -.13, .86, 1.21); box(M, mat('screen', '#07090b', .06, soft=0), -.292, .292, -.162, -.159, .868, 1.202, 0); box(M, DARK(), -.02, .02, -.15, -.12, .745, .9); box(M, DARK(), -.11, .11, -.2, -.06, .745, .755); chair(M @ T((0, -W - .12, 0)) @ Rz(math.pi)); lamp(M, L / 2 - .15, -.14, .745)
    elif t == 'counter':
        m = mat(f'cab{c}', c or '#59706f', .42); cabinet(M, m, -L / 2, L / 2, W - .03, .1, .87, max(1, round(L / .6)), drawers=True); box(M, DARK(), -L / 2, L / 2, -W + .1, 0, 0, .1); box(M, mat('splash', '#e9e8e3', .15, tex='marble_01', size=1.6, tint=.45, bump=0), -L / 2, L / 2, -.012, 0, .91, 1.0)
        if i['main']:
            a, b = sorted((U(L * .3), U(L * .3 + .5))); y0, y1 = -W + .12, -.13; top = STONE(); box(M, top, -L / 2, a, -W, 0, .87, .91, .003); box(M, top, b, L / 2, -W, 0, .87, .91, .003); box(M, top, a, b, -W, y0, .87, .91, .003); box(M, top, a, b, y1, 0, .87, .91, .003); st = STEEL(); box(M, st, a, b, y0, y1, .7, .71); box(M, st, a - .004, a, y0, y1, .7, .9); box(M, st, b, b + .004, y0, y1, .7, .9); box(M, st, a, b, y0 - .004, y0, .7, .9); box(M, st, a, b, y1, y1 + .004, .7, .9)
            x = (a + b) / 2; rod(M, st, (x, -.08, .91), (x, -.08, 1.2), .012); q = [(x, -.08 - .09 + .09 * math.cos(k * math.pi / 10), 1.2 + .09 * math.sin(k * math.pi / 10)) for k in range(11)]
            for p, r in zip(q, q[1:]): rod(M, st, p, r, .012)
            rod(M, st, q[-1], (q[-1][0], q[-1][1], 1.13), .012); u0, u1 = L * .62, min(L, L * .62 + .55); a, b = sorted((U(u0), U(u1))); box(M, mat('hob', '#0b0c0e', .05, soft=0), a, b, -W + .07, -.07, .91, .916, .002)
            for k, (dx, dy, r) in enumerate(((.25, .3, .085), (.75, .3, .07), (.25, .72, .07), (.75, .72, .085))): lathe(M @ T((a + (b - a) * dx, -W + .07 + (W - .14) * dy, .9164)), mat('ring', '#3a3d40', .2, soft=0), [(r - .002, 0), (r, 0)])
        else: box(M, STONE(), -L / 2, L / 2, -W, 0, .87, .91, .003); put(model('wicker_basket_01'), M @ T((L / 2 - .35, -W / 2, .91)), .8); put(model('potted_plant_04'), M @ T((-L / 2 + .25, -W / 2 + .08, .91)), 1.1)
    elif t == 'island': cabinet(M @ T((0, -.05, 0)), mat(f'cab{c}', c or '#59706f', .42), -L / 2 + .05, L / 2 - .05, W - .1, .1, .87, max(2, round(L / .6))); box(M, STONE(), -L / 2, L / 2, -W, 0, .87, .92, .003); put(model('wooden_bowl_01'), M @ T((0, -W / 2, .92)), 1.2)
    elif t == 'fridge': box(M, STEEL(), -L / 2, L / 2, -W + .03, 0, .02, 1.85, .006); box(M, STEEL(), -L / 2, L / 2, -W, -W + .028, .03, .7, .008); box(M, STEEL(), -L / 2, L / 2, -W, -W + .028, .706, 1.85, .008); box(M, STEEL(), L / 2 - .07, L / 2 - .05, -W - .04, -W - .02, .85, 1.5, .006)
    elif t == 'shelf':
        put(model('steel_frame_shelves_01'), M @ T((0, -W / 2, 0)), (L / 1.1, min(1, W / .5), .88))
    elif t == 'toilet':
        c = CERAMIC(); box(M, c, -L / 2 + .02, L / 2 - .02, -.18, -.01, .4, .8, .03); E = M @ T((0, -W * .56, 0)); lathe(E, c, [(0, 0), (.12, 0), (.125, .08), (.15, .2), (.19, .36), (.195, .4), (.17, .405), (.14, .3), (.06, .22), (0, .2)], .95, 1.25); lathe(E, WHITE(), [(0, .43), (.17, .432), (.197, .42), (.197, .408), (0, .406)], .95, 1.25)
    elif t == 'basin':
        cabinet(M, OAK(), -L / 2, L / 2, W, .38, .8, 2 if L > .6 else 1); box(M, WHITE(), -L / 2, L / 2, -W, 0, .8, .825, .003); lathe(M @ T((0, -W / 2, .825)), CERAMIC(), [(0, .012), (.1, .014), (.16, .05), (.185, .12), (.195, .12), (.17, .04), (.1, 0), (0, 0)], min(1.1, L / .45), .95); rod(M, STEEL(), (0, -.05, .825), (0, -.05, 1.05), .014); rod(M, STEEL(), (0, -.05, 1.04), (0, -.19, 1.03), .011); box(M, mat('mirror', '#e8eced', .01, 1, soft=0), -L / 2 + .04, L / 2 - .04, -.015, 0, 1.15, 2, .002)
    elif t == 'shower': box(M, WHITE(), -L / 2, L / 2, -W, 0, 0, .05, .01); o = box(M, glass('screenglass', '#eef5f3'), -L / 2, L / 2, -W, -W + .008, .05, 2.05, 0); o.visible_shadow = False; rod(M, STEEL(), (0, -.04, .9), (0, -.04, 2.1), .011); rod(M, STEEL(), (0, -.04, 2.1), (0, -.34, 2.1), .011); lathe(M @ T((0, -.34, 2.07)), STEEL(), [(0, .02), (.12, .02), (.12, 0), (0, 0)])
    elif t == 'washer':
        for x in ((-.31, .31) if L > 1.1 else (0,)): box(M, WHITE(), x - .298, x + .298, -W + .01, 0, .01, .85, .012); K = M @ T((x, -W + .01, .42)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); lathe(K, STEEL(), [(.2, 0), (.2, .02), (.165, .025), (.16, .005)]); lathe(K, mat('port', '#14181c', .03, soft=0), [(.16, .006), (.1, .02), (0, .025)]); box(M, DARK(), x + .02, x + .26, -W + .006, -W + .012, .74, .8, .001)


def curtain(o, r, x0, x1):
    """A hanging curtain in soft folds, on the room side of an outer wall."""
    v = o['v']; z = FL + o['floor'] * UP; low = o['at'] < .02; y = .27 if low else (HOUSE['w'] if v else HOUSE['h']) - .27; n, k = int((x1 - x0) * 70), 14; pts = []; seed = rnd.random() * 6
    for a in range(k + 1):
        for b in range(n + 1): u = x0 + (x1 - x0) * b / n; h = a / k; d = math.sin(b / n * (x1 - x0) * 46 + seed + math.sin(h * 2) * .3) * (.022 + .016 * (1 - h)); p = P(y + d, u, z + .015 + h * 2.5) if v else P(u, y + d, z + .015 + h * 2.5); pts.append(p)
    add('curtain', pts, [(a * (n + 1) + b, a * (n + 1) + b + 1, (a + 1) * (n + 1) + b + 1, (a + 1) * (n + 1) + b) for a in range(k) for b in range(n)], sheer(), None, True)


def sheer():
    if 'sheer' in mats: return mats['sheer']
    m = mat('sheer', '#efe9dd', .8, tex='rough_linen', size=.5, tint=.7, bump=.2, soft=0); N, L = m.node_tree.nodes, m.node_tree.links; t, x = N.new('ShaderNodeBsdfTranslucent'), N.new('ShaderNodeMixShader'); t.inputs[0].default_value = rgb('#f3ecdf'); x.inputs[0].default_value = .4; L.new(N['Principled BSDF'].outputs[0], x.inputs[1]); L.new(t.outputs[0], x.inputs[2]); L.new(x.outputs[0], N['Material Output'].inputs[0]); return m


def art(i):
    """Two quiet pictures on the wall above a sofa."""
    M, L, W, s = frame(i); wall = next((w for w in D['walls'] if w['room'] == i['room'] and w['side'] == i['side']), None)
    if not wall: return
    v = i['side'] in ('left', 'right'); c = i['y'] + i['h'] / 2 if v else i['x'] + i['w'] / 2
    if c - .75 < wall['from'] or c + .75 > wall['to'] or any(o['floor'] == i['floor'] and o['v'] == wall['v'] and abs(o['at'] - wall['at']) < .03 and o['pos'] < c + .75 and o['pos'] + o['width'] > c - .75 for o in D['openings'] + D['doors']): return
    back = {'left': i['x'] - wall['at'] - wall['n'], 'right': wall['at'] - wall['n'] - i['x'] - i['w'], 'garden': i['y'] - wall['at'] - wall['n'], 'street': wall['at'] - wall['n'] - i['y'] - i['h']}[i['side']]; M = M @ T((0, max(-.02, back), 0))
    for x, hue in ((-.37, ('#c98a5a', '#2f4a57')), (.37, ('#33424d', '#cfa27a'))):
        box(M, DARK(), x - .31, x + .31, -.028, -.002, 1.2, 2.0, .003); box(M, mat('paper', '#f2eee5', .8, soft=0), x - .295, x + .295, -.0295, -.027, 1.215, 1.985, 0); F = M @ T((x, -.0302, 1.6)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); lathe(F @ T((.04 if x < 0 else -.05, .1, 0)), mat('ink' + hue[0], hue[0], .8, soft=0), [(0, 0), (.13, 0)]); lathe(F @ T((-.03, -.12, .0004)), mat('ink' + hue[1], hue[1], .8, soft=0), [(0, 0), (.19, 0)], 1, .55)


sees = lambda f: OUTSIDE or f == CAM['floor'] or any(r['kind'] == 'stair' for r in D['rooms'])
step(12, 'Placing the furniture…')
for i in D['items']:
    if sees(i['floor']): item(i); i['t'] == 'sofa' and art(i)
skirt = mat('skirt', '#f3f1eb', .35)
for w in D['walls']:
    if not sees(w['floor']) or w['kind'] in ('bath', 'ensuite', 'stair'): continue
    holes = sorted((d['pos'] - .01, d['pos'] + d['width'] + .01) for d in D['doors'] if d['floor'] == w['floor'] and d['v'] == w['v'] and abs(d['at'] - w['at']) < .03 and d['pos'] < w['to'] and d['pos'] + d['width'] > w['from']); a = w['from']; z = FL + w['floor'] * UP; sg = 1 if w['side'] in ('left', 'garden') else -1; n0, n1 = sorted((w['at'] + sg * w['n'], w['at'] + sg * (w['n'] + .012)))
    for p, q in holes + [(w['to'], 0)]:
        if p - a > .02: A, B = (P(n0, a), P(n1, p)) if w['v'] else (P(a, n0), P(p, n1)); box(Matrix(), skirt, min(A.x, B.x), max(A.x, B.x), min(A.y, B.y), max(A.y, B.y), z, z + .08, .003)
        a = q
for o in D['openings']:
    if o.get('front') or not sees(o['floor']): continue
    r = next((r for r in D['rooms'] if r['key'] == o['room']), None)
    if not r or r['kind'] not in ('living', 'bed', 'master', 'parents', 'office', 'dining', 'family') or o['width'] < 1.1: continue
    lo, hi = (r['y'], r['y'] + r['h']) if o['v'] else (r['x'], r['x'] + r['w']); lo += .1 if lo > .05 else .22; hi -= .1 if hi < (HOUSE['h'] if o['v'] else HOUSE['w']) - .05 else .22; w = min(.45, o['width'] * .16 + .16); ends = [(max(lo, o['pos'] - w + .12), min(hi, o['pos'] + .14)), (max(lo, o['pos'] + o['width'] - .14), min(hi, o['pos'] + o['width'] + w - .12))]; near = lambda a, b: any(i['floor'] == o['floor'] and i['t'] != 'rug' and (i['y'] < b and i['y'] + i['h'] > a and abs(i['x'] + (0 if o['at'] < .02 else i['w']) - o['at']) < .36 if o['v'] else i['x'] < b and i['x'] + i['w'] > a and abs(i['y'] + (0 if o['at'] < .02 else i['h']) - o['at']) < .36) for i in D['items'])
    ends = [(a, b) for a, b in ends if b - a > .15 and not near(a, b)]
    if not ends or not o.get('glass') and (len(ends) < 2 or near(ends[0][0], ends[1][1])): continue
    done = [curtain(o, r, a, b) for a, b in ends]
    if done:
        y = .27 if o['at'] < .02 else (HOUSE['w'] if o['v'] else HOUSE['h']) - .27; z = FL + o['floor'] * UP + 2.54; a, b = max(lo, min(ends[0][0], o['pos'] - .1) - .06), min(hi, max(ends[-1][1], o['pos'] + o['width'] + .1) + .06); rod(Matrix(), DARK(), P(y, a, z) if o['v'] else P(a, y, z), P(y, b, z) if o['v'] else P(b, y, z), .012)
for r in D['rooms']:  # small lights in the ceiling
    if not sees(r['floor']) or r['kind'] == 'stair': continue
    nx, ny = max(1, round(r['w'] / 2.2)), max(1, round(r['h'] / 2.2)); z = FL + r['floor'] * UP + HI
    for a in range(nx):
        for b in range(ny): p = P(r['x'] + (a + .5) * r['w'] / nx, r['y'] + (b + .5) * r['h'] / ny, z); lathe(T(p), mat('bulb', '#ffe9c9', .5, emit=6, soft=0), [(0, -.004), (.038, -.004)]); lathe(T(p), WHITE(), [(.038, -.004), (.05, -.006), (.054, 0)]); o = light(p + Vector((0, 0, -.05)), 14, '#fff0dc', .03); o.data.type = 'SPOT'; o.data.spot_size = math.radians(110); o.data.spot_blend = .8

# ---- garden, street and sky
step(22, 'Planting the garden…')
pw, ph = PLOT['w'], PLOT['h']; hx0, hy0, hx1, hy1 = OX, OZ, OX + HOUSE['w'], OZ + HOUSE['h']
def ground(name, m, x0, z0, x1, z1, y): return add(name, [(x0, -z1, y), (x1, -z1, y), (x1, -z0, y), (x0, -z0, y)], [(0, 1, 2, 3)], m)
lawn = mat('lawn', '#4a6428', .95, tex='leafy_grass', size=3., tint=.8, bump=.6, soft=0)
ground('far', mat('far', '#465a2a', 1, tex='leafy_grass', size=5., tint=.8, soft=0), -120, -120, 120, ph / 2, -.03); ground('far', mats['far'], -120, ph / 2 + 10.4, 120, 140, -.03); ground('lawn', lawn, -pw / 2, -ph / 2, pw / 2, ph / 2, 0)
walk = mat('walk', '#bdb9b0', .8, tex='concrete_floor_worn_001', size=2.6, tint=.3, bump=.4); road = mat('road', '#55585c', .8, tex='asphalt_02', size=3, tint=.15, bump=.5, soft=0)
box(Matrix(), walk, -120, 120, -(ph / 2 + 1.8), -ph / 2, -.1, .05, .02); ground('road', road, -120, ph / 2 + 1.8, 120, ph / 2 + 8.8, -.06); box(Matrix(), walk, -120, 120, -(ph / 2 + 10.4), -(ph / 2 + 8.8), -.1, .05, .02)
for x in range(-60, 60, 4): ground('line', mat('line', '#e6e2d8', .7, soft=0), x, ph / 2 + 5.24, x + 2, ph / 2 + 5.34, -.055)
busy = [(hx0 - .1, hy0 - .1, hx1 + .1, hy1 + .1)]
for q in D['meshes']:  # nothing grows through decks, paths and the drive
    if q['name'][0] == 'd' and q['name'][1:] in '123' or q['name'] in ('stone', 'drive'):
        a = array('f'); a.frombytes(base64.b64decode(q['p']))
        for k in range(0, len(a), 9 * 12): x, z = a[k:k + 108:3], a[k + 2:k + 108:3]; busy.append((min(x) - .06, min(z) - .06, max(x) + .06, max(z) + .06))
free = lambda x, z, m=0: not any(a - m < x < c + m and b - m < z < d + m for a, b, c, d in busy)


def scatter(name, kids, spots, size):
    """Stands many copies of a few small plants on spots. Each spot is a tiny face that carries one turned copy."""
    for n, k in enumerate(kids):
        v, f = [], []
        for x, z, s in spots[n::len(kids)]: a = rnd.random() * 6.3; s *= size * .5; b = len(v); v += [(x + math.cos(a + q * math.pi / 2) * s * 1.414, -z + math.sin(a + q * math.pi / 2) * s * 1.414, 0) for q in range(4)]; f.append((b, b + 1, b + 2, b + 3))
        if not f: continue
        o = add(name, v, f, lawn); o.instance_type = 'FACES'; o.use_instance_faces_scale = True; o.show_instancer_for_render = False; e = bpy.data.objects.new(name, None); e.instance_type = 'COLLECTION'; e.instance_collection = k; root.objects.link(e); e.parent = o


eye = P(CAM['x'], CAM['y']); half = math.atan(math.tan(math.radians(CAM['fov']) / 2) * 1.6) + .2; look = Vector((-math.sin(CAM['yaw']), math.cos(CAM['yaw'])))
def seen(x, z, far):
    d = Vector((x - eye.x, -z - eye.y)); return d.length < 1.5 or d.length < far and look.angle(d, 0) < half
grass = [model('grass_medium_01', rf'geonodes_large_{c}_LOD1$', center=True) for c in 'abc']; spots = []
for _ in range(int(pw * ph * 170)):
    x, z = rnd.uniform(-pw / 2, pw / 2), rnd.uniform(-ph / 2, ph / 2)
    if seen(x, z, 32) and free(x, z): spots.append((x, z, rnd.uniform(.5, .85)))
scatter('grass', grass, spots, 1)
hedge = [model('searsia_lucida', rf'searsia_lucida_{c}_LOD2$', center=True) for c in 'abc']; k, spots = 0, []
for x in [-pw / 2 + .5 + i * .3 for i in range(int((pw - .6) / .3))]: spots.append((x, -ph / 2 + rnd.uniform(.25, .8), rnd.uniform(.72, 1.)))
for s in (-1, 1):
    for z in [-ph / 2 + 1.1 + i * .3 for i in range(int((ph - 4.5) / .3))]: free(s * (pw / 2 - .45), z, .2) and spots.append((s * (pw / 2 - rnd.uniform(.2, .65)), z, rnd.uniform(.6, .8)))
scatter('hedge', hedge, spots, 1)
beds = [(x, hy1 + .45) for x in [hx0 + .5 + i * .42 for i in range(int((hx1 - hx0 - .8) / .42))] if free(x, hy1 + .5, .3)]
if beds:
    soil = mat('soil', '#4a3a2c', 1, tex='gravel_concrete', size=1.2, tint=.7, bump=.9, soft=0); run = []
    for x, z in beds:
        if run and x - run[-1] < .5: run.append(x); continue
        if len(run) > 1: ground('soil', soil, run[0] - .3, hy1 + .02, run[-1] + .3, hy1 + .95, .012)
        run = [x]
    if len(run) > 1: ground('soil', soil, run[0] - .3, hy1 + .02, run[-1] + .3, hy1 + .95, .012)
    scatter('flowers', [model('periwinkle_plant', r'0[12]_LOD2$', center=False), model('fern_02', 'fern_02_b$', center=True), model('anthurium_botany_01', '01_c$', center=True)], [(x + rnd.uniform(-.1, .1), z + rnd.uniform(-.12, .25), rnd.uniform(.75, 1.05)) for x, z in beds], 1)
def tree(kind, x, z, s): put(model(kind, {'tree_small_02': '_geometry_nodes$|02_LOD0$', 'jacaranda_tree': '_geometry_nodes$', 'island_tree_01': '_geometry_nodes$'}[kind], center=True), T((x, -z, 0)) @ Rz(rnd.random() * 6), s)
trees = [('jacaranda_tree', -pw * .42, -ph / 2 - 7, .5), ('jacaranda_tree', pw * .3, -ph / 2 - 9, .58), ('jacaranda_tree', pw * .02, -ph / 2 - 15, .55), ('island_tree_01', -pw / 2 + 2, -ph / 2 + 2.2, .9), ('tree_small_02', pw / 2 - 2, -ph / 2 + 2.3, 1), ('jacaranda_tree', -pw / 2 - 7, ph * .05, .42), ('jacaranda_tree', pw / 2 + 8, ph * .1, .45), ('jacaranda_tree', -14, ph / 2 + 17, .5), ('jacaranda_tree', 9, ph / 2 + 19, .55)]
side = 1 if CAM.get('x', 0) < HOUSE['w'] / 2 else -1; trees.append(('tree_small_02', side * (pw / 2 - 2.2), ph / 2 - 2.4, 1.05))
for t in trees: (free(t[1], t[2], 1) and tree(*t))
back = next((d for d in D['openings'] if d.get('glass')), None)
if back and OZ - -ph / 2 > 2.4: put(model('outdoor_table_chair_set_01'), T(P(back['pos'] + back['width'] / 2, -1.55, FL - .05)) @ Rz(.5))
for x, z, w, h, a in ((-pw / 2 - 14, -4, 10, 9, '#d9cfbd'), (pw / 2 + 14, -3, 11, 9, '#c9cdc9'), (-8, ph / 2 + 24, 12, 9, '#d5c9b8'), (12, ph / 2 + 25, 11, 9, '#cfd3d2')):  # quiet neighbors
    m = mat('nb' + a, a, .85, tex='painted_plaster_wall', size=3, tint=.7); box(Matrix(), m, x - w / 2, x + w / 2, -z - h / 2, -z + h / 2, 0, 3.2, .01); add('nr', [(x - w / 2 - .5, -z - h / 2 - .5, 3.1), (x + w / 2 + .5, -z - h / 2 - .5, 3.1), (x + w / 2 + .5, -z + h / 2 + .5, 3.1), (x - w / 2 - .5, -z + h / 2 + .5, 3.1), (x - w / 4, -z, 5.6), (x + w / 4, -z, 5.6)], [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)], mat('nroof', '#5a544e', .8, tex='gravel_concrete', size=2, tint=.4))
    for k in range(3): box(Matrix(), mat('nwin', '#1a232b', .05, soft=0), x - w / 2 + 1 + k * w / 3, x - w / 2 + 2.4 + k * w / 3, -z - h / 2 - .02 if z < ph / 2 else -z + h / 2 - .02, -z - h / 2 + .02 if z < ph / 2 else -z + h / 2 + .02, 1, 2.3, 0)

sx, sy, sz = D['sun']; sun = Vector((sx, -sz, sy)).normalized(); up = max(.05, math.asin(max(-1, min(1, sun.z)))); az = math.atan2(sun.x, sun.y)
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True; N, L = world.node_tree.nodes, world.node_tree.links; bg = N['Background']; sky = N.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in sky.bl_rna.properties['sky_type'].enum_items else sky.sky_type
sky.sun_elevation = up; sky.sun_rotation = az; sky.sun_disc = True; sky.sun_size = math.radians(1.2); L.new(sky.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .12
hdri = 'evening_road_01_puresky' if up < math.radians(14) else 'kloofendal_48d_partly_cloudy_puresky'; img = bpy.data.images.load(str(next((LIB / hdri).glob('*.exr')))); env, co, mp, b2, mx, lp = N.new('ShaderNodeTexEnvironment'), N.new('ShaderNodeTexCoord'), N.new('ShaderNodeMapping'), N.new('ShaderNodeBackground'), N.new('ShaderNodeMixShader'), N.new('ShaderNodeLightPath'); env.image = img
L.new(co.outputs['Generated'], mp.inputs[0]); L.new(mp.outputs[0], env.inputs[0]); L.new(env.outputs[0], b2.inputs[0]); mp.inputs['Rotation'].default_value[2] = az + 1.9; b2.inputs[1].default_value = 1.
s = N.new('ShaderNodeMath'); s.operation = 'MAXIMUM'; L.new(lp.outputs['Is Camera Ray'], s.inputs[0]); L.new(lp.outputs['Is Glossy Ray'], s.inputs[1]); L.new(s.outputs[0], mx.inputs[0]); L.new(bg.outputs[0], mx.inputs[1]); L.new(b2.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], N['World Output'].inputs[0])

# ---- the camera of the plan
step(30, 'Setting up the camera…')
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); root.objects.link(co); scene.camera = co; cam.sensor_fit = 'VERTICAL'; cam.angle = math.radians(CAM['fov']); cam.clip_start = .03; cam.clip_end = 600
co.location = P(CAM['x'], CAM['y'], CAM['h'] + (0 if OUTSIDE else FL + CAM['floor'] * UP)); co.rotation_euler = (math.pi / 2 + CAM['pitch'], 0, CAM['yaw']); R = scene.render; R.engine = 'CYCLES'; C = scene.cycles
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try: pr.compute_device_type = kind; pr.get_devices()
        except TypeError: continue
        if any(d.type == kind for d in pr.devices):
            for d in pr.devices: d.use = d.type == kind
            C.device = 'GPU'; C.denoiser = 'OPTIX' if kind == 'OPTIX' else 'OPENIMAGEDENOISE'; break
except Exception as e: print('no graphics card:', e)
C.use_denoising = True; C.denoiser = 'OPENIMAGEDENOISE'; C.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; C.max_bounces = 10; C.diffuse_bounces = 5; C.transparent_max_bounces = 24; C.sample_clamp_indirect = 6; C.caustics_reflective = C.caustics_refractive = False; C.use_adaptive_sampling = True; C.adaptive_threshold = .012; R.use_persistent_data = True
V = scene.view_settings; V.view_transform = 'AgX'; V.look = 'AgX - Medium High Contrast'; I = R.image_settings; V.use_white_balance = not OUTSIDE; V.white_balance_temperature = 5500; W, H = 1920, 1200

# a small first photo tells how bright the real one must be, like a camera does
step(34, 'Measuring the light…')
tmp = str(Path(OUT).with_suffix('.exr')); R.resolution_x, R.resolution_y = 192, 120; C.samples = 48; I.file_format = 'OPEN_EXR'; R.filepath = tmp; bpy.ops.render.render(write_still=True)
q = bpy.data.images.load(tmp); q.colorspace_settings.name = 'Non-Color'; a = array('f', [0]) * len(q.pixels); q.pixels.foreach_get(a); lum = sorted(.2126 * a[k] + .7152 * a[k + 1] + .0722 * a[k + 2] for k in range(0, len(a), 4)); Path(tmp).unlink()
logs = [math.log2(max(v, 1e-4)) for v in lum[len(lum) // 20: -len(lum) // 12]]; mean = 2 ** (sum(logs) / len(logs)); V.exposure = max(-6, min(9, math.log2((.185 if OUTSIDE else .34) / mean))); b2.inputs[1].default_value = max(.05, min(40, (1.7 if OUTSIDE else 9) * 2 ** -V.exposure * .55)); print('light', mean, 'exposure', V.exposure)

step(40, 'Following the light…')
I.file_format = 'JPEG'; I.quality = 94; R.filepath = OUT; R.resolution_x, R.resolution_y = (960, 600) if QUICK else (W, H); C.samples = 96 if QUICK else 640 if D.get('fine') else 256
bpy.ops.render.render(write_still=True); step(99, 'Saving the photo…')
