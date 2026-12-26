"""Rebuilds a house from Plan Maker with real materials and takes one photo.
blender -b --factory-startup -Y -P house.py -- scene.json photo.jpg [--quick]"""
import base64, json, math, random, re, sys
from array import array
from pathlib import Path
import bmesh, bpy, numpy
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
D = json.loads(Path(args[0]).read_text('utf-8')); OUT = args[1]; QUICK = '--quick' in args
LIB = Path(__file__).resolve().parent / 'assets'
FL, UP, HI = .3, 2.95, 2.7
OX, OZ = D['origin']; PLOT, HOUSE, CAM = D['plot'], D['house'], D['cam']
rnd = random.Random(7); TOUR = D.get('tour') or []; OUTSIDE = bool(CAM.get('out')) and not TOUR; STYLE = D.get('style') or {}; PAINTED = set(STYLE.get('painted') or []); LAND = PLOT.get('pts'); VIEW = None if TOUR else CAM.get('view'); CLIP = VIEW and VIEW.get('clip')
step = lambda n, t: print(f'STEP {n} {t}', flush=True)
step(6, 'Building the house…')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; root = scene.collection
P = lambda x, y, z=0: Vector((x + OX, -(y + OZ), z))  # plan meters to Blender


# ---- materials
mats = {}
rgb = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4))) + (1,)


def deep(h):
    """Sun and the camera lift the middle tones, so paint is mixed a little deeper to look like its chip. White stays white."""
    c = rgb(h)[:3]; k = max(.6, (.2126 * c[0] + .7152 * c[1] + .0722 * c[2]) ** .25); return '#' + ''.join(f'{round(255 * (v * 12.92 if v <= .0031308 else 1.055 * v ** (1 / 2.4) - .055)):02x}' for v in (min(1, x * k) for x in c))


def mean(img):
    """How bright a texture is on average, so a paint can be laid over its pattern and stay the chosen color."""
    if 'mean' not in img: a = numpy.empty(len(img.pixels), numpy.float32); img.pixels.foreach_get(a); a = a.reshape(-1, img.channels)[::37, :3]; img['mean'] = float((numpy.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4) @ numpy.array((.2126, .7152, .0722))).mean())
    return img['mean']


def mat(name, color='#cccccc', rough=.6, metal=0, tex=None, size=2., tint=0., bump=.25, turn=0, soft=.004, gain=None, coat=0, sheen=0, emit=0, dye=0):
    """One material. tex: a texture folder, size: how many meters one picture covers, tint: how much of color to mix in.
    dye: the color is exact and only the light and dark of the texture shows through, this much."""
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
        if dye:
            w, k, x = N.new('ShaderNodeRGBToBW'), N.new('ShaderNodeMapRange'), N.new('ShaderNodeVectorMath'); g = mean(c.node.image); L.new(c, w.inputs[0]); k.inputs['From Max'].default_value = 2 * g; k.inputs['To Min'].default_value, k.inputs['To Max'].default_value = 1 - dye, 1 + dye; L.new(w.outputs[0], k.inputs['Value']); x.operation = 'SCALE'; x.inputs[0].default_value = rgb(color)[:3]; L.new(k.outputs[0], x.inputs['Scale']); c = x.outputs[0]; tint = 0; gain = None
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
def STONE():
    c = STYLE.get('top') or '#eeece7'
    if c in PAINTED: return mat('stonetop', deep(c), .22, tex='concrete_floor_worn_001', size=1.6, dye=.12, bump=0)
    light = sum(rgb(c)[:3]) > 1.6
    if c in ('#b98d5f', '#b08a5e'): return mat('stonetop', c, .35, tex='wood_table', size=1.1, tint=.35, bump=.05)
    return mat('stonetop', c, .14, tex='marble_01' if light else 'concrete_floor_worn_001', size=1.6, tint=.45 if light else .82, bump=0)
HANDLE = lambda: mat('handle', STYLE['metal'], .3, metal=1) if STYLE.get('metal') else DARK()
VANITY = lambda: mat('vanity', deep(STYLE['vanity']), .42) if STYLE.get('vanity') in PAINTED else mat('vanity', STYLE.get('vanity') or '#b48a5c', .42, tex=None if (STYLE.get('vanity') or '#b') in ('#f1f0ec', '#26292c') else 'wood_table', size=1.3, tint=.5, bump=.06)
def CAB(c=None): c = c or STYLE.get('cab') or '#59706f'; return mat(f'cab{c}', deep(c) if c in PAINTED else c, .42)
FLOOR = {'oak': ('laminate_floor_02', 2.2, '#c9a274', .15), 'walnut': ('wood_floor', 2., '#6d452b', .5), 'gray': ('laminate_floor_02', 2.2, '#a09a92', .6)}


def surface(name, color):
    """The app's own material names, turned into real surfaces."""
    if name == 'glass': return glass()
    k = name[:3]
    if color in PAINTED: color = deep(color); PAINTED.add(color)
    if color in PAINTED:  # paint and stain: exactly the chosen color, with the material under it still showing
        if k == 'wpl': return mat(name, color, .85, tex='painted_plaster_wall', size=2.5, dye=.35, bump=.4)
        if k == 'wbk': return masonry(name, color, .215, .065, .011, .05, .7, joint=color)
        if k == 'wst': return masonry(name, color, .52, .24, .014, .05, .75, joint=color)
        if k == 'wcc': return mat(name, color, .8, tex='concrete_wall_001', size=2.4, dye=.45, bump=.5)
        if k == 'wtm': return mat(name, color, .55, tex='raw_plank_wall', size=2.2, dye=.75, bump=.7, turn=(0, 90, 0))
        if k == 'rmb': return mat(name, color, .85, tex='gravel_concrete', size=2., dye=.4, bump=.5)
        if name.startswith('wet'): return mat(name, color, .18, tex='floor_tiles_02', size=2., dye=.5, bump=.3, soft=0)
    if name.startswith('gate'): return mat(name, color, .34, coat=.25, soft=.003)
    if k == 'wpl': return mat(name, color, .85, tex='painted_plaster_wall', size=2.5, tint=.88, bump=.4)
    if k == 'wbd': return siding(name, color)
    if k == 'wbk': return masonry(name, color, .215, .065, .011, .22)
    if k == 'wst': return masonry(name, color, .52, .24, .014, .16)
    if k == 'wcc': return mat(name, color, .8, tex='concrete_wall_001', size=2.4, tint=.35, bump=.5)
    if k == 'wtm': return mat(name, color, .55, tex='raw_plank_wall', size=2.2, dye=.7, bump=.7, turn=(0, 90, 0))
    if k == 'rmb': return mat(name, color, .85, tex='gravel_concrete', size=2., dye=.45, bump=.5)
    if k == 'rsm': return seams(name, color)
    if k == 'rcl': return tiles(name, color)
    if k == 'rsh': return shingles(name, color)
    if name == 'w1': return mat(name, '#f2f0ea', .8, tex='painted_plaster_wall', size=2.5, tint=.7, bump=.35)
    if name == 'w2': return siding(name, '#f3f2ec')
    if name == 'a2': return siding(name, '#e6e3da')
    if name == 'w3': return mat(name, '#ecd9b9', .85, tex='beige_wall_001', size=2.5, tint=.6, bump=.5)
    if name == 'a1': return mat(name, '#96602f', .55, tex='raw_plank_wall', size=2.2, dye=.7, bump=.7, turn=(0, 90, 0))
    if name == 'a3': return mat(name, '#cdb996', .9, tex='concrete_wall_001', size=1.8, tint=.55, bump=.8)
    if name in ('f1', 'f2') or name in ('floak', 'flwalnut', 'flgray'):
        t, s, c, k = FLOOR[{'f1': 'oak', 'f2': 'walnut'}.get(name, name[2:])]; return mat(name, c if name != 'f2' else '#8f6340', .3, tex=t, size=s, tint=k, bump=.12, soft=0)
    if name in ('f3', 'd3', 'flclay'): return mat(name, '#bd7f55', .35, tex='floor_tiles_02', size=2., tint=.7, bump=.4, soft=0)
    if name == 'flstone': return mat(name, '#4d5257', .3, tex='floor_tiles_02', size=2.4, tint=.8, bump=.3, soft=0)
    if name.startswith('wet') or name == 'fltile': return mat(name, color if name.startswith('wet') and name != 'wet' else '#dfe3e2', .18, tex='floor_tiles_02', size=2., tint=.75, bump=.3, soft=0)
    if name in ('d1', 'd2'): return mat(name, '#8c6441' if name == 'd1' else '#8b7a68', .6, tex='wood_floor_deck', size=2., dye=.7, bump=.35)
    if name == 'r1': return mat(name, '#43484d', .85, tex='gravel_concrete', size=2., dye=.45, bump=.5)
    if name == 'r2': return seams(name, '#2f353a')
    if name == 'r3': return tiles(name, '#a8502c')
    if name.startswith('under'): return mat(name, color, .5, tex='synthetic_wood' if 'modern' in name else None, size=1.6, tint=.35, bump=.3)
    if name in ('in', 'ceil', 'slab') or name.startswith('paint'): return mat(name, {'in': '#f0ede6', 'ceil': '#f6f5f1', 'slab': '#f2f0ea'}.get(name, color), .85, tex='plastered_wall', size=2., tint=.93, bump=.06, soft=.003)
    if name in ('stone', 'base'): return mat(name, '#b9b5ac', .75, tex='concrete_floor_worn_001', size=2.2, tint=.4, bump=.4, soft=.008)
    if name == 'garagefloor': return mat(name, '#85827c', .6, tex='concrete_floor_worn_001', size=2.6, tint=.45, bump=.3, soft=0)
    if name == 'drive': return mat(name, '#aaa79f', .8, tex='concrete_floor_worn_001', size=3, tint=.4, bump=.3)
    if name == 'pv': return mat(name, '#0d1a33', .08, .2, coat=1)
    if name.startswith('idoor'): return mat(name, '#ece8df' if name == 'idoor' else color, .4, tex='wood_table' if color in ('#b98d5f', '#6d4a33') else None, size=1.4, tint=.5, bump=.08)
    if name.startswith('dr'): return mat(name, color, .4, tex='wood_table', size=1.4, tint=.55, bump=.15) if 'wood' in name else mat(name, color, .45)
    if name == 'teak': return mat(name, '#8f6a47', .5, tex='synthetic_wood', size=1.2, tint=.3)
    if name.startswith('fr') or name.startswith('po') or name.startswith('tr'): return mat(name, color, .4)
    return mat(name, color, .6)


def lines(name, color, make, rough, metal=0, joint=None):
    m = mat(name, color, rough, metal); N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; g, s = N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Position'], s.inputs[0]); n = N.new('ShaderNodeBump'); n.inputs['Distance'].default_value = .03; n.inputs['Strength'].default_value = 1; h = make(N, L, s, g); L.new(h, n.inputs['Height']); e = N['Bevel'] if 'Bevel' in N else None; e and L.new(e.outputs[0], n.inputs['Normal']); L.new(n.outputs[0], b.inputs['Normal'])
    if joint:  # a thin shadow line beside every seam, so it also reads from the street
        c = rgb(color); x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs['A'].default_value = c; x.inputs['B'].default_value = tuple(v * .42 for v in c[:3]) + (1,); f = math_(N, L, 'FRACT', math_(N, L, 'MULTIPLY', along(N, L, s, g), 1 / joint[0])); L.new(math_(N, L, 'MULTIPLY', math_(N, L, 'GREATER_THAN', f, joint[1]), math_(N, L, 'LESS_THAN', f, joint[2])), x.inputs['Factor']); L.new(x.outputs['Result'], b.inputs['Base Color'])
    return m


def math_(N, L, op, a, b=None):
    x = N.new('ShaderNodeMath'); x.operation = op
    for i, v in enumerate((a, b)):
        if v is not None: L.new(v, x.inputs[i]) if hasattr(v, 'links') else setattr(x.inputs[i], 'default_value', v)
    return x.outputs[0]


def along(N, L, s, g):
    """How far along the wall or roof a point lies, whichever way it faces."""
    q = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['True Normal'], q.inputs[0]); side = math_(N, L, 'GREATER_THAN', math_(N, L, 'ABSOLUTE', q.outputs['X']), math_(N, L, 'ABSOLUTE', q.outputs['Y'])); x = N.new('ShaderNodeMix'); L.new(side, x.inputs['Factor']); L.new(s.outputs['X'], x.inputs[2]); L.new(s.outputs['Y'], x.inputs[3]); return x.outputs[0]


siding = lambda n, c: lines(n, c, lambda N, L, s, g: math_(N, L, 'GREATER_THAN', math_(N, L, 'FRACT', math_(N, L, 'MULTIPLY', along(N, L, s, g), 1 / .3)), .86), .5, 0, (.3, .83, .87))


def masonry(name, color, w, h, gap, vary, rough=.88, roof=False, joint=None):
    """Bricks, stone blocks or shingles: every piece a little different, with a joint around it."""
    m = mat(name, color, rough); N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; g, s, v, t = N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeSeparateXYZ'), N.new('ShaderNodeCombineXYZ'), N.new('ShaderNodeTexBrick'); L.new(g.outputs['Position'], s.inputs[0]); L.new(along(N, L, s, g), v.inputs[0]); L.new(s.outputs['Z'], v.inputs[1]); L.new(v.outputs[0], t.inputs['Vector']); c = rgb(color); light = sum(c[:3]) > 1.4
    t.inputs['Color1'].default_value = tuple(min(1, x * (1 + vary * 1.4)) for x in c[:3]) + (1,); t.inputs['Color2'].default_value = tuple(x * (1 - vary * 1.5) for x in c[:3]) + (1,); t.inputs['Mortar'].default_value = tuple(x * .3 for x in c[:3]) + (1,) if roof else tuple(x * .86 for x in rgb(joint)[:3]) + (1,) if joint else rgb('#bdb7ac') if light else rgb('#a39b90'); t.inputs['Scale'].default_value = 1; t.inputs['Brick Width'].default_value = w; t.inputs['Row Height'].default_value = h; t.inputs['Mortar Size'].default_value = gap / 2; t.inputs['Mortar Smooth'].default_value = .2
    z, k, y = N.new('ShaderNodeTexNoise'), N.new('ShaderNodeHueSaturation'), N.new('ShaderNodeMapRange'); z.inputs['Scale'].default_value = 9; z.inputs['Detail'].default_value = 6; L.new(g.outputs['Position'], z.inputs['Vector']); y.inputs['To Min'].default_value = .72; y.inputs['To Max'].default_value = 1.25; L.new(z.outputs[0], y.inputs[0]); L.new(y.outputs[0], k.inputs['Value']); L.new(t.outputs['Color'], k.inputs['Color']); L.new(k.outputs[0], b.inputs['Base Color'])
    p = N.new('ShaderNodeBump'); p.inputs['Distance'].default_value = .012 if roof else .007; p.inputs['Strength'].default_value = 1; e = math_(N, L, 'SUBTRACT', math_(N, L, 'MULTIPLY', z.outputs[0], .35), t.outputs['Fac'])
    if roof: e = math_(N, L, 'ADD', e, math_(N, L, 'FRACT', math_(N, L, 'MULTIPLY', s.outputs['Z'], -1 / h)))
    L.new(e, p.inputs['Height']); L.new(p.outputs[0], b.inputs['Normal']); return m


shingles = lambda n, c: masonry(n, c, .24, .085, .008, .28, .9, True)
def seams(n, c):
    long = HOUSE['w'] >= HOUSE['h']; return lines(n, c, lambda N, L, s, g: math_(N, L, 'GREATER_THAN', math_(N, L, 'FRACT', math_(N, L, 'MULTIPLY', s.outputs['X' if long else 'Y'], 1 / .42)), .93), .4, .5, (.42, .89, .935) if (HOUSE['w'] >= HOUSE['h']) else None)
def tiles(n, c):
    def make(N, L, s, g):
        x = along(N, L, s, g)
        w = math_(N, L, 'ABSOLUTE', math_(N, L, 'SINE', math_(N, L, 'MULTIPLY', x, math.pi / .26))); return math_(N, L, 'ADD', math_(N, L, 'MULTIPLY', w, 1.6), math_(N, L, 'FRACT', math_(N, L, 'MULTIPLY', s.outputs['Z'], -1 / .15)))
    m = lines(n, c, make, .75); N, L = m.node_tree.nodes, m.node_tree.links; t, r = N.new('ShaderNodeTexNoise'), N.new('ShaderNodeValToRGB'); t.inputs['Scale'].default_value = 3.5; r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = tuple(v * .5 for v in rgb(c)[:3]) + (1,), tuple(min(1, v * 1.15) for v in rgb(c)[:3]) + (1,); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .3, .7; co = N.new('ShaderNodeTexCoord'); L.new(co.outputs['Object'], t.inputs['Vector']); L.new(t.outputs[0], r.inputs[0]); L.new(r.outputs[0], N['Principled BSDF'].inputs['Base Color']); return m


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
    if name in ('searsia_lucida',) or name.startswith('grass'):  # fresh green instead of late summer
        for m in {s.material for o in g.objects for s in o.material_slots if s.material}:
            t = m.node_tree
            for slot in [i for n in t.nodes if n.type in ('BSDF_PRINCIPLED', 'GROUP') for i in n.inputs if i.name in ('Base Color', 'Diffuse', 'Diffuse Dead', 'Color') and i.links]:
                l = slot.links; h = t.nodes.new('ShaderNodeHueSaturation'); g_ = name.startswith('grass'); h.inputs['Value'].default_value = 2.5 if g_ else .8; h.inputs['Hue'].default_value = .515 if g_ else .55; h.inputs['Saturation'].default_value = 1.05 if g_ else 1.25; o = l[0].from_socket; t.links.new(o, h.inputs['Color']); t.links.new(h.outputs[0], slot)
    groups[key] = g; return g


def put(g, at, scale=1):
    o = bpy.data.objects.new(g.name, None); o.instance_type = 'COLLECTION'; o.instance_collection = g; root.objects.link(o); o.matrix_world = at @ (Matrix.Diagonal((*scale, 1)) if isinstance(scale, tuple) else Matrix.Scale(scale, 4)); return o


T, Rz = Matrix.Translation, lambda a: Matrix.Rotation(a, 4, 'Z')
sewn = {}
def sew(kind, at, m, c, size, tilt=None):
    """A cushion, pillow or blanket from the cloth simulation (cloth.py), made to measure."""
    if not sewn:
        with bpy.data.libraries.load(str(Path(__file__).resolve().parent / 'soft.blend'), link=False) as (src, dst): kinds = list(src.objects); dst.objects = list(kinds)
        sewn.update({k: o.data for k, o in zip(kinds, dst.objects)})
    k = f'{kind}{m.name}'
    if k not in sewn: sewn[k] = sewn[kind].copy(); sewn[k].materials.clear(); sewn[k].materials.append(m)
    o = bpy.data.objects.new(kind, sewn[k]); root.objects.link(o); o.matrix_world = at @ T(c) @ (tilt or Matrix()) @ Matrix.Diagonal((*size, 1)); return o


# ---- the house itself, exactly the shapes of the app
for i, q in enumerate(D['meshes']):
    a = array('f'); a.frombytes(base64.b64decode(q['p'])); n = len(a) // 3
    if q['name'] in ('seat', 'teak'): continue
    v = [(a[k], -a[k + 2], a[k + 1]) for k in range(0, len(a), 3)]
    o = add(q['name'], v, [(k, k + 1, k + 2) for k in range(0, n, 3)], surface(q['name'], q['color'])); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.0002); b.to_mesh(o.data); b.free()
    if q['name'] == 'glass': o.visible_shadow = False


# ---- parked cars, from car.blend (made by car.py)
if D.get('cars'):
    with bpy.data.libraries.load(str(Path(__file__).resolve().parent / 'car.blend'), link=False) as (src, dst): dst.objects = list(src.objects)
    for i, k in enumerate(D['cars']):
        for o in dst.objects:
            c = bpy.data.objects.new(f'{o.name}{i}', o.data); root.objects.link(c); c.matrix_world = T((k['x'], -k['z'], k['y']))
            if o.name == 'car_paint': m = o.data.materials[0].copy(); m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = rgb(k['color']); c.material_slots[0].link = 'OBJECT'; c.material_slots[0].material = m


# ---- inside: each piece stands with its back at y = 0 and looks toward -y
def level_of(i): return .02 if i.get('room') == 'out' else FL + i['floor'] * UP  # garden pieces stand on the grass
def frame(i):
    side = i['side']; v = side in ('left', 'right'); L, W = (i['h'], i['w']) if v else (i['w'], i['h']); z = level_of(i); x, y, w, h = i['x'], i['y'], i['w'], i['h']
    at, a = {'left': ((x, y + h / 2), math.pi / 2), 'right': ((x + w, y + h / 2), -math.pi / 2), 'street': ((x + w / 2, y + h), math.pi)}.get(side, ((x + w / 2, y), 0)); return T(P(*at, z)) @ Rz(a), L, W, -1 if side in ('left', 'street') else 1


def cabinet(M, m, x0, x1, d, z0, z1, n, handle='bar', drawers=False, body=None):
    box(M, m, x0, x1, -d + .02, 0, z0, body or z1, .002); w = (x1 - x0) / n
    for k in range(n):
        a, b = x0 + k * w + .0015, x0 + (k + 1) * w - .0015; rows = [(z0, z1)] if not (drawers and k % 3 == 1) else [(z0, z0 + (z1 - z0) * .4), (z0 + (z1 - z0) * .4 + .003, z0 + (z1 - z0) * .75), (z0 + (z1 - z0) * .75 + .003, z1)]
        for p, q in rows:
            box(M, m, a, b, -d, -d + .019, p, q, .002)
            if handle == 'knob': lathe(M @ T(((a + b) / 2, -d, q - .06)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), HANDLE(), [(0, .028), (.013, .024), (.015, .016), (.006, .008), (.006, 0)])
            elif handle == 'bar': box(M, HANDLE(), a + .04, b - .04, -d - .018, -d - .008, q - .045, q - .035, .002) if q - p < 1 else box(M, HANDLE(), (b if k % 2 == 0 else a) - .05 * (1 if k % 2 == 0 else -1) - .005, (b if k % 2 == 0 else a) - .05 * (1 if k % 2 == 0 else -1) + .005, -d - .02, -d - .008, 1, 1.35, .002)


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
        for k in range(n):
            x = -L / 2 + arm + inner * (k + .5); flip = Rz(math.pi if k % 2 else 0); sew('seat', M, m, (x, -W / 2 - .1, .375), (inner + .012, W - .18, .2), flip); sew('back', M, m, (x, -.3, .645), (inner + .01, .5, .24), Matrix.Rotation(math.radians(-74), 4, 'X') @ flip)
        for x, q, a, z in ((-L / 2 + arm + .27, '#ded4c2', .2, .46), (L / 2 - arm - .28, '#a8623f', -.24, .46), (L / 2 - arm - .62, '#cfc4b0', .1, .4)): sew('pillow', M, cloth(q, 'rough_linen', .5), (x, -.47, .455 + z / 2), (z, z, .16), Rz(a) @ Matrix.Rotation(math.radians(-66), 4, 'X'))
    elif t == 'chair': put(model('mid_century_lounge_chair', center=True), M @ T((0, -W / 2, 0)) @ Rz(.0), min(1, (max(L, W) + .12) / 1.))
    elif t == 'coffee':
        a = 0 if i['w'] >= i['h'] else math.pi / 2; C = T(P(i['x'] + i['w'] / 2, i['y'] + i['h'] / 2, level_of(i))) @ Rz(a); q = max(i['w'], i['h']) / 1.2; put(model('modern_coffee_table_01'), C, (q, min(i['w'], i['h']) / .6, 1)); z = books(C, -.18, .03, .392, 3, .2); put(model('wooden_bowl_01'), C @ T((.24, -.03, .392)), .8); put(model('ceramic_vase_04'), C @ T((-.42, -.08, .392)), .55)
    elif t == 'rug':
        C = P(i['x'], i['y'], level_of(i)); w, h, n = i['w'], i['h'], 60; v = [(x * w / n, -y * h / n, .012 + rnd.uniform(-.0012, .0012)) for y in range(n + 1) for x in range(n + 1)]; o = add('rug', v, [(y * (n + 1) + x, (y + 1) * (n + 1) + x, (y + 1) * (n + 1) + x + 1, y * (n + 1) + x + 1) for y in range(n) for x in range(n)], cloth('#d8cfbf', 'wool_boucle', .6), T(C), True); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .012
    elif t == 'tv':
        put(model('modern_wooden_cabinet'), M @ T((0, -.27, 0)), (L / 2.44, min(1, (W + .06) / .52), .8)); w = min(L, 1.45); box(M, DARK(), -w / 2, w / 2, -.23, -.195, .6, .6 + w * .565, .006); box(M, mat('screen', '#07090b', .06, soft=0), -w / 2 + .008, w / 2 - .008, -.2315, -.229, .609, .591 + w * .565, 0)
        for x in (-1, 1): box(M, DARK(), x * w * .36 - .012, x * w * .36 + .012, -.3, -.12, .545, .557, .003); box(M, DARK(), x * w * .36 - .01, x * w * .36 + .01, -.225, -.2, .55, .62, .002)
        put(model('ceramic_vase_01'), M @ T((L / 2 - .1, -.36, .545)), .6); books(M, -L / 2 + .17, -.38, .545, 3)
    elif t == 'plant':
        k = max(.8, min(1.15, i['w'] / .43)); C = T(P(i['x'] + i['w'] / 2, i['y'] + i['h'] / 2, level_of(i))) @ Rz(rnd.random() * 6); put(model('potted_plant_01'), C, k)
    elif t == 'table':
        z = level_of(i); a = 0 if i['w'] >= i['h'] else math.pi / 2; C = T(P(i['x'] + i['w'] / 2, i['y'] + i['h'] / 2, z)) @ Rz(a); l, w = max(i['w'], i['h']), min(i['w'], i['h']); box(C, OAK(), -l / 2, l / 2, -w / 2, w / 2, .715, .75, .008)
        for x in (-1, 1):
            for y in (-1, 1): rod(C, DARK(), (x * (l / 2 - .22), y * (w / 2 - .16), .715), (x * (l / 2 - .1), y * (w / 2 - .07), 0), .022, .015)
        n = 3 if l > 1.7 else 2
        for k in range(n):
            for e in (-1, 1): chair(C @ T(((k + .5) / n * l - l / 2, e * (w / 2 + .13), 0)) @ Rz((0 if e > 0 else math.pi) + rnd.uniform(-.06, .06)))
        put(model('wooden_bowl_01'), C @ T((-.12, .02, .75)), 1.1); put(model('ceramic_vase_02'), C @ T((.22, .03, .75)), .9)
        top = z + HI; put(model('modern_ceiling_lamp_01'), T(C.translation + Vector((0, 0, top - z - 1.17)))); light(C.translation + Vector((0, 0, 1.62)), 9, '#ffd9a8', .1)
    elif t == 'bed':
        b = cloth(c or '#8d9a92', 'rough_linen', .7); box(M, OAK(), -L / 2, L / 2, -W, -.05, .12, .3, .01); soft(M, b, (0, -.05, .62), (L + .06, .1, .98), .02, 14, crease=0); soft(M, cloth('#f4f2ec', 'cotton_jersey', .5), (0, -W / 2 - .03, .42), (L - .04, W - .14, .26), .02, 12, crease=0)
        sew('blanket', M, cloth('#efeae0', 'cotton_jersey', .5), (0, -W / 2 - .03, .553), (L - .04, W - .14, .72)); soft(M, cloth('#a9785a' if not c else c, 'wool_boucle', .5), (0, -W + .5, .585), (L + .03, .52, .06), .02, 12, crease=.003)
        for e in ((-1, 1) if L > 1.5 else (0,)): w = min(.72, L / (2 if e else 1) - .06); sew('pillow', M, cloth('#fbfaf6', 'cotton_jersey', .5), (e * L / 4, -.27, .7), (w, .48, .19), Matrix.Rotation(-.62, 4, 'X')); sew('pillow', M, cloth(c or '#a9785a', 'rough_linen', .5), (e * L / 4, -.47, .7), (w * .7, .4, .16), Matrix.Rotation(-.95, 4, 'X'))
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
        m = CAB(c); cabinet(M, m, -L / 2, L / 2, W - .03, .1, .87, max(1, round(L / .6)), STYLE.get('handle', 'bar'), True, .69 if i['main'] else None); box(M, DARK(), -L / 2, L / 2, -W + .1, 0, 0, .1); box(M, mat('splash', '#e9e8e3', .15, tex='marble_01', size=1.6, tint=.45, bump=0), -L / 2, L / 2, -.012, 0, .91, 1.0)
        if i['main']:
            a, b = sorted((U(L * .3), U(L * .3 + .5))); y0, y1 = -W + .12, -.13; top = STONE(); box(M, top, -L / 2, a, -W, 0, .87, .91, .003); box(M, top, b, L / 2, -W, 0, .87, .91, .003); box(M, top, a, b, -W, y0, .87, .91, .003); box(M, top, a, b, y1, 0, .87, .91, .003); st = STEEL(); box(M, st, a, b, y0, y1, .7, .71); box(M, st, a - .004, a, y0, y1, .7, .9); box(M, st, b, b + .004, y0, y1, .7, .9); box(M, st, a, b, y0 - .004, y0, .7, .9); box(M, st, a, b, y1, y1 + .004, .7, .9)
            x = (a + b) / 2; rod(M, st, (x, -.08, .91), (x, -.08, 1.2), .012); q = [(x, -.08 - .09 + .09 * math.cos(k * math.pi / 10), 1.2 + .09 * math.sin(k * math.pi / 10)) for k in range(11)]
            for p, r in zip(q, q[1:]): rod(M, st, p, r, .012)
            rod(M, st, q[-1], (q[-1][0], q[-1][1], 1.13), .012); u0, u1 = L * .62, min(L, L * .62 + .55); a, b = sorted((U(u0), U(u1))); box(M, mat('hob', '#0b0c0e', .05, soft=0), a, b, -W + .07, -.07, .91, .916, .002)
            for k, (dx, dy, r) in enumerate(((.25, .3, .085), (.75, .3, .07), (.25, .72, .07), (.75, .72, .085))): lathe(M @ T((a + (b - a) * dx, -W + .07 + (W - .14) * dy, .9164)), mat('ring', '#3a3d40', .2, soft=0), [(r - .002, 0), (r, 0)])
        else: box(M, STONE(), -L / 2, L / 2, -W, 0, .87, .91, .003); put(model('wicker_basket_01'), M @ T((L / 2 - .35, -W / 2, .91)), .8); put(model('potted_plant_04'), M @ T((-L / 2 + .25, -W / 2 + .08, .91)), 1.1)
    elif t == 'island': cabinet(M @ T((0, -.05, 0)), CAB(c), -L / 2 + .05, L / 2 - .05, W - .1, .1, .87, max(2, round(L / .6)), STYLE.get('handle', 'bar')); box(M, STONE(), -L / 2, L / 2, -W, 0, .87, .92, .003); put(model('wooden_bowl_01'), M @ T((0, -W / 2, .92)), 1.2)
    elif t == 'fridge': box(M, STEEL(), -L / 2, L / 2, -W + .03, 0, .02, 1.85, .006); box(M, STEEL(), -L / 2, L / 2, -W, -W + .028, .03, .7, .008); box(M, STEEL(), -L / 2, L / 2, -W, -W + .028, .706, 1.85, .008); box(M, STEEL(), L / 2 - .07, L / 2 - .05, -W - .04, -W - .02, .85, 1.5, .006)
    elif t == 'shelf':
        put(model('steel_frame_shelves_01'), M @ T((0, -W / 2, 0)), (L / 1.1, min(1, W / .5), .88))
    elif t == 'toilet':
        c = CERAMIC(); box(M, c, -L / 2 + .02, L / 2 - .02, -.18, -.01, .4, .8, .03); E = M @ T((0, -W * .56, 0)); lathe(E, c, [(0, 0), (.12, 0), (.125, .08), (.15, .2), (.19, .36), (.195, .4), (.17, .405), (.14, .3), (.06, .22), (0, .2)], .95, 1.25); lathe(E, WHITE(), [(0, .43), (.17, .432), (.197, .42), (.197, .408), (0, .406)], .95, 1.25)
    elif t == 'basin':
        cabinet(M, VANITY(), -L / 2, L / 2, W, .38, .8, 2 if L > .6 else 1); box(M, WHITE(), -L / 2, L / 2, -W, 0, .8, .825, .003); lathe(M @ T((0, -W / 2, .825)), CERAMIC(), [(0, .012), (.1, .014), (.16, .05), (.185, .12), (.195, .12), (.17, .04), (.1, 0), (0, 0)], min(1.1, L / .45), .95); rod(M, STEEL(), (0, -.05, .825), (0, -.05, 1.05), .014); rod(M, STEEL(), (0, -.05, 1.04), (0, -.19, 1.03), .011); box(M, mat('mirror', '#e8eced', .01, 1, soft=0), -L / 2 + .04, L / 2 - .04, -.015, 0, 1.15, 2, .002)
    elif t == 'shower': box(M, WHITE(), -L / 2, L / 2, -W, 0, 0, .05, .01); o = box(M, glass('screenglass', '#eef5f3'), -L / 2, L / 2, -W, -W + .008, .05, 2.05, 0); o.visible_shadow = False; rod(M, STEEL(), (0, -.04, .9), (0, -.04, 2.1), .011); rod(M, STEEL(), (0, -.04, 2.1), (0, -.34, 2.1), .011); lathe(M @ T((0, -.34, 2.07)), STEEL(), [(0, .02), (.12, .02), (.12, 0), (0, 0)])
    elif t == 'washer':
        for x in ((-.31, .31) if L > 1.1 else (0,)): box(M, WHITE(), x - .298, x + .298, -W + .01, 0, .01, .85, .012); K = M @ T((x, -W + .01, .42)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); lathe(K, STEEL(), [(.2, 0), (.2, .02), (.165, .025), (.16, .005)]); lathe(K, mat('port', '#14181c', .03, soft=0), [(.16, .006), (.1, .02), (0, .025)]); box(M, DARK(), x + .02, x + .26, -W + .006, -W + .012, .74, .8, .001)


low_side = lambda o: o['side'] in ('left', 'garden') if o.get('side') in ('left', 'garden', 'right', 'street') else o['at'] < .02
def curtain(o, r, x0, x1):
    """A hanging curtain in soft folds, on the room side of an outer wall."""
    v = o['v']; z = FL + o['floor'] * UP; low = low_side(o); y = o['at'] + (.27 if low else -.27); n, k = int((x1 - x0) * 70), 14; pts = []; seed = rnd.random() * 6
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


sees = lambda f: OUTSIDE or TOUR or f == CAM['floor'] or any(r['kind'] == 'stair' for r in D['rooms'])
step(12, 'Placing the furniture…')
SHINE = {'#b8923f': dict(rough=.25, metal=1), '#f0892c': dict(rough=.6, emit=5), '#f6d26a': dict(rough=.6, emit=2), '#7fb8cc': dict(rough=.04, coat=1)}
def tinted(c):
    """A plain color from the catalog: brass shines, leaves and earth are dull, the rest is satin paint."""
    if c in PAINTED: return CAB(c)
    v = rgb(c); green = v[1] > v[0] * 1.15 and v[1] > v[2] * 1.3; return mat(f'cab{c}', c, **(SHINE.get(c) or dict(rough=.75 if green else .42)))
PLAIN = {'linen': lambda c: cloth(c or '#efeae0', 'cotton_jersey', .5), 'cloth': lambda c: cloth(c or '#8b9a9e', 'poly_wool_herringbone', .45), 'blanket': lambda c: cloth(c or '#a9785a', 'rough_linen', .5), 'rug': lambda c: cloth(c or '#d8cfbf', 'wool_boucle', .6), 'oak': lambda c: (mat(f'oak{c}', deep(c), .42) if c in PAINTED else mat(f'oak{c}', c, .42, tex='wood_table', size=1.3, dye=.6, bump=.06)) if c else OAK(), 'dark': lambda c: HANDLE() if c else DARK(), 'white': lambda c: CERAMIC(), 'steel': lambda c: STEEL(), 'cab': lambda c: tinted(c or '#59706f'), 'stoneTop': lambda c: STONE(), 'mirror': lambda c: mat('mirror', '#e8eced', .01, 1, soft=0), 'mist': lambda c: glass('screenglass', '#eef5f3'), 'felt': lambda c: mat('felt', '#23543d', .95, tex='wool_boucle', size=.4, tint=.9, soft=0)}
for q in D.get('plain') or []:  # pieces without a better model
    if not sees(q['floor']): continue
    k, _, c = q['k'].partition(':'); x0, y0, x1, y1, z0, z1 = q['b']; z = FL + q['floor'] * UP; w, d, h = x1 - x0, y1 - y0, z1 - z0; at = T(P((x0 + x1) / 2, (y0 + y1) / 2, z)); fabric = k in ('cloth', 'linen', 'blanket')
    if q.get('disc'):
        if k == 'linen' and .15 < w < .65 and .1 < h < .4 and z0 > .4: lathe(at, mat('shade', '#f3ead8', .8, emit=.6), [(w / 2, z0), (w * .4, z1)]); light(at @ Vector((0, 0, (z0 + z1) / 2)), 7 if w > .3 else 4, '#ffd6a0', .06); continue
        m = PLAIN.get(k, PLAIN['oak'])(c); e = min(h * .45, w * .2, .03 if fabric else .004); lathe(at, m, [(0, z0), (w / 2 - e, z0), (w / 2 - e * .3, z0 + e * .3), (w / 2, z0 + e), (w / 2, z1 - e), (w / 2 - e * .3, z1 - e * .3), (w / 2 - e, z1), (0, z1)]); continue
    m = PLAIN.get(k, PLAIN['oak'])(c)
    if fabric and 'book' not in str(q.get('t')) and q.get('t') != 'shelf' and sorted((w, d, h))[0] > .07 and sorted((w, d, h))[1] > .22: soft(at, m, (0, 0, (z0 + z1) / 2), (w, d, h), .03, 9 if max(w, d) < 1 else 18, crease=.002)
    else: o = box(at, m, -w / 2, w / 2, -d / 2, d / 2, z0, z1, .03 if fabric else .006 if min(w, d, h) > .03 else .002); o.visible_shadow = k != 'mist'
for i in D['items']:
    if sees(i['floor']): item(i); i['t'] in ('sofa', 'bed') and (i['t'] == 'sofa' or max(i['w'], i['h']) < 2.6) and art(i)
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
    lo, hi = (r['y'], r['y'] + r['h']) if o['v'] else (r['x'], r['x'] + r['w']); lo += .1 if lo > .05 else .22; hi -= .1 if hi < (HOUSE['h'] if o['v'] else HOUSE['w']) - .05 else .22; w = min(.45, o['width'] * .16 + .16); ends = [(max(lo, o['pos'] - w + .12), min(hi, o['pos'] + .14)), (max(lo, o['pos'] + o['width'] - .14), min(hi, o['pos'] + o['width'] + w - .12))]; near = lambda a, b: any(i['floor'] == o['floor'] and i['t'] != 'rug' and (i['y'] < b and i['y'] + i['h'] > a and abs(i['x'] + (0 if low_side(o) else i['w']) - o['at']) < .36 if o['v'] else i['x'] < b and i['x'] + i['w'] > a and abs(i['y'] + (0 if low_side(o) else i['h']) - o['at']) < .36) for i in D['items'])
    ends = [(a, b) for a, b in ends if b - a > .15 and not near(a, b)]
    if not ends or not o.get('glass') and (len(ends) < 2 or near(ends[0][0], ends[1][1])): continue
    done = [curtain(o, r, a, b) for a, b in ends]
    if done:
        y = o['at'] + (.27 if low_side(o) else -.27); z = FL + o['floor'] * UP + 2.54; a, b = max(lo, min(ends[0][0], o['pos'] - .1) - .06), min(hi, max(ends[-1][1], o['pos'] + o['width'] + .1) + .06); rod(Matrix(), DARK(), P(y, a, z) if o['v'] else P(a, y, z), P(y, b, z) if o['v'] else P(b, y, z), .012)
for o in D['openings']:  # a sheet behind the panels of a garage door, so no daylight comes through the joints
    if o.get('gate') and not o['v']: q = o['at'] + (.06 if low_side(o) else -.06); a, b = P(o['pos'], q), P(o['pos'] + o['width'], q); z = FL + o['floor'] * UP; box(Matrix(), DARK(), a.x, b.x, a.y - .012, a.y + .012, z + o['sill'], z + o['top'], 0)
for r in D['rooms']:  # small lights in the ceiling
    if not sees(r['floor']) or r['kind'] == 'stair': continue
    nx, ny = max(1, round(r['w'] / 2.2)), max(1, round(r['h'] / 2.2)); z = FL + r['floor'] * UP + HI
    for a in range(nx):
        for b in range(ny): p = P(r['x'] + (a + .5) * r['w'] / nx, r['y'] + (b + .5) * r['h'] / ny, z); lathe(T(p), mat('bulb', '#ffe9c9', .5, emit=6, soft=0), [(0, -.004), (.038, -.004)]); lathe(T(p), WHITE(), [(.038, -.004), (.05, -.006), (.054, 0)]); o = light(p + Vector((0, 0, -.05)), 14, '#fff0dc', .03); o.data.type = 'SPOT'; o.data.spot_size = math.radians(110); o.data.spot_blend = .8

# ---- garden, street and sky
step(22, 'Planting the garden…')
pw, ph = PLOT['w'], PLOT['h']; hx0, hy0, hx1, hy1 = OX, OZ, OX + HOUSE['w'], OZ + HOUSE['h']
def ground(name, m, x0, z0, x1, z1, y): return add(name, [(x0, -z1, y), (x1, -z1, y), (x1, -z0, y), (x0, -z0, y)], [(0, 1, 2, 3)], m)
lawn = mat('lawn', '#2b3d14', .95, tex='leafy_grass', size=3., dye=.4, bump=.6, soft=0)
ground('far', mat('far', '#32451a', 1, tex='leafy_grass', size=5., dye=.45, soft=0), -120, -120, 120, ph / 2, -.03); ground('far', mats['far'], -120, ph / 2 + 10.4, 120, 140, -.03); 
LOT = [(x - pw / 2, y - ph / 2) for x, y in LAND] if LAND else None
def on_lot(x, z):
    if not LOT: return True
    c = False
    for (x0, z0), (x1, z1) in zip(LOT, LOT[-1:] + LOT[:-1]):
        if (z0 > z) != (z1 > z) and x < (x1 - x0) * (z - z0) / (z1 - z0) + x0: c = not c
    return c
if LOT:
    b = bmesh.new(); bmesh.ops.triangle_fill(b, use_beauty=True, edges=[b.edges.new(e) for e in (lambda v: list(zip(v, v[1:] + v[:1])))([b.verts.new((x, -z, 0)) for x, z in LOT])], normal=(0, 0, 1)); me = bpy.data.meshes.new('lawn'); b.to_mesh(me); b.free(); me.materials.append(lawn); root.objects.link(bpy.data.objects.new('lawn', me))
else: ground('lawn', lawn, -pw / 2, -ph / 2, pw / 2, ph / 2, 0)
walk = mat('walk', '#bdb9b0', .8, tex='concrete_floor_worn_001', size=2.6, tint=.3, bump=.4); road = mat('road', '#55585c', .8, tex='asphalt_02', size=3, tint=.15, bump=.5, soft=0)
box(Matrix(), walk, -120, 120, -(ph / 2 + 1.8), -ph / 2, -.1, .05, .02); ground('road', road, -120, ph / 2 + 1.8, 120, ph / 2 + 8.8, -.06); box(Matrix(), walk, -120, 120, -(ph / 2 + 10.4), -(ph / 2 + 8.8), -.1, .05, .02)
for x in range(-60, 60, 4): ground('line', mat('line', '#e6e2d8', .7, soft=0), x, ph / 2 + 5.24, x + 2, ph / 2 + 5.34, -.055)
ANY = HOUSE.get('free'); low = [r for r in D['rooms'] if not r['floor']]
busy = [(OX + r['x'] - .1, OZ + r['y'] - .1, OX + r['x'] + r['w'] + .1, OZ + r['y'] + r['h'] + .1) for r in low] if ANY else [(hx0 - .1, hy0 - .1, hx1 + .1, hy1 + .1)]
busy += [(OX + i['x'] - .05, OZ + i['y'] - .05, OX + i['x'] + i['w'] + .05, OZ + i['y'] + i['h'] + .05) for i in D['items'] if i['room'] == 'out' and i['t'] in ('smallpool', 'hottub', 'shed', 'vegbed', 'planter', 'firepit', 'bbq')]
wall_at = lambda x: not ANY or any(OX + r['x'] < x < OX + r['x'] + r['w'] and abs(OZ + r['y'] + r['h'] - hy1) < .05 for r in low)
for q in D['meshes']:  # nothing grows through decks, paths and the drive
    if q['name'][0] == 'd' and q['name'][1:] in '123' or q['name'] in ('stone', 'drive'):
        a = array('f'); a.frombytes(base64.b64decode(q['p']))
        for k in range(0, len(a), 9 * 12): x, z = a[k:k + 108:3], a[k + 2:k + 108:3]; busy.append((min(x) - .06, min(z) - .06, max(x) + .06, max(z) + .06))
free = lambda x, z, m=0: on_lot(x, z) and not any(a - m < x < c + m and b - m < z < d + m for a, b, c, d in busy)


def scatter(name, kids, spots, size):
    """Stands many copies of a few small plants on spots. Each spot is a tiny face that carries one turned copy."""
    for n, k in enumerate(kids):
        v, f = [], []
        for x, z, s in spots[n::len(kids)]: a = rnd.random() * 6.3; s *= size * .5; b = len(v); v += [(x + math.cos(a + q * math.pi / 2) * s * 1.414, -z + math.sin(a + q * math.pi / 2) * s * 1.414, 0) for q in range(4)]; f.append((b, b + 1, b + 2, b + 3))
        if not f: continue
        o = add(name, v, f, lawn); o.instance_type = 'FACES'; o.use_instance_faces_scale = True; o.show_instancer_for_render = False; e = bpy.data.objects.new(name, None); e.instance_type = 'COLLECTION'; e.instance_collection = k; root.objects.link(e); e.parent = o


eye = P(CAM['x'], CAM['y']); half = math.atan(math.tan(math.radians(CAM['fov']) / 2) * 1.6) + .2; look = Vector((-math.sin(CAM['yaw']), math.cos(CAM['yaw'])))
def seen(x, z, far):
    if TOUR or VIEW: return True
    d = Vector((x - eye.x, -z - eye.y)); return d.length < 1.5 or d.length < far and look.angle(d, 0) < half
grass = [model('grass_medium_01', rf'geonodes_large_{c}_LOD1$', center=True) for c in 'abc']; spots = []
for _ in range(int(pw * ph * 170)):
    x, z = rnd.uniform(-pw / 2, pw / 2), rnd.uniform(-ph / 2, ph / 2)
    if seen(x, z, 32) and free(x, z): spots.append((x, z, rnd.uniform(.5, .85)))
scatter('grass', grass, spots, 1)
hedge = [model('searsia_lucida', rf'searsia_lucida_{c}_LOD2$', center=True) for c in 'abc']; k, spots = 0, []
if LOT:
    for (x0, z0), (x1, z1) in zip(LOT, LOT[1:] + LOT[:1]):
        n = math.hypot(x1 - x0, z1 - z0); nx, nz = (z1 - z0) / n, -(x1 - x0) / n
        if nz > .72 and max(z0, z1) > ph / 2 - .05: continue
        for i in range(int((n - .5) / .3)): t = (i * .3 + .3) / n; q = rnd.uniform(.25, .7); x, z = x0 + (x1 - x0) * t - nx * q, z0 + (z1 - z0) * t - nz * q; z < ph / 2 - 3 and free(x, z, .2) and spots.append((x, z, rnd.uniform(.65, .9)))
else:
    for x in [-pw / 2 + .5 + i * .3 for i in range(int((pw - .6) / .3))]: spots.append((x, -ph / 2 + rnd.uniform(.25, .8), rnd.uniform(.72, 1.)))
    for s in (-1, 1):
        for z in [-ph / 2 + 1.1 + i * .3 for i in range(int((ph - 4.5) / .3))]: free(s * (pw / 2 - .45), z, .2) and spots.append((s * (pw / 2 - rnd.uniform(.2, .65)), z, rnd.uniform(.6, .8)))
scatter('hedge', hedge, spots, 1)
bushes = [(x, hy1 + .5, rnd.uniform(.42, .62)) for x in [hx0 + .5 + i * .85 for i in range(int((hx1 - hx0 - .8) / .85))] if wall_at(x) and free(x, hy1 + .5, .35)]; scatter('hedge', hedge, bushes, 1)
beds = [(x, hy1 + .75) for x in [hx0 + .5 + i * .42 for i in range(int((hx1 - hx0 - .8) / .42))] if wall_at(x) and free(x, hy1 + .75, .3)]
if beds:
    soil = mat('soil', '#4a3a2c', 1, tex='gravel_concrete', size=1.2, tint=.7, bump=.9, soft=0); run = []
    for x, z in beds:
        if run and x - run[-1] < .5: run.append(x); continue
        if len(run) > 1: ground('soil', soil, run[0] - .3, hy1 + .02, run[-1] + .3, hy1 + 1.15, .012)
        run = [x]
    if len(run) > 1: ground('soil', soil, run[0] - .3, hy1 + .02, run[-1] + .3, hy1 + 1.15, .012)
    scatter('flowers', [model('periwinkle_plant', r'0[12]_LOD2$', center=False), model('fern_02', 'fern_02_b$', center=True), model('anthurium_botany_01', '01_c$', center=True)], [(x + rnd.uniform(-.1, .1), z + rnd.uniform(-.12, .25), rnd.uniform(.75, 1.05)) for x, z in beds], 1)
def tree(kind, x, z, s): put(model(kind, {'tree_small_02': '_geometry_nodes$|02_LOD0$', 'jacaranda_tree': '_geometry_nodes$', 'island_tree_01': '_geometry_nodes$'}[kind], center=True), T((x, -z, 0)) @ Rz(rnd.random() * 6), s)
trees = [('jacaranda_tree', -pw * .42, -ph / 2 - 7, .5), ('jacaranda_tree', pw * .3, -ph / 2 - 9, .58), ('jacaranda_tree', pw * .02, -ph / 2 - 15, .55), ('island_tree_01', -pw / 2 + 2, -ph / 2 + 2.2, .9), ('tree_small_02', pw / 2 - 2, -ph / 2 + 2.3, 1), ('jacaranda_tree', -pw / 2 - 7, ph * .05, .42), ('jacaranda_tree', pw / 2 + 8, ph * .1, .45), ('jacaranda_tree', -14, ph / 2 + 17, .5), ('jacaranda_tree', 9, ph / 2 + 19, .55)]
side = 1 if CAM.get('x', 0) < HOUSE['w'] / 2 else -1; trees.append(('tree_small_02', side * (pw / 2 - 2.2), ph / 2 - 2.4, 1.05))
if VIEW:  # nothing may stand between the camera and the house
    mid = Vector((OX + HOUSE['w'] / 2, OZ + HOUSE['h'] / 2)); a_ = Vector((eye.x, -eye.y)); d_ = mid - a_
    def hides(x, z, m):
        p = Vector((x, z)) - a_; k = max(0, min(1, p.dot(d_) / max(d_.dot(d_), .01))); return k < .97 and (p - d_ * k).length < m + (1 - k) * 1
    trees = [t for t in trees if not hides(t[1], t[2], 5)]
for t in trees: (abs(t[1]) > pw / 2 or abs(t[2]) > ph / 2 or free(t[1], t[2], 1)) and tree(*t)
front = D.get('front')
if front and not front['v'] and front['at'] > .1:  # a planter, a pot, a mat and lights beside the front door
    z = FL - .04; a, w, y = front['pos'], front['width'], front['at']; box(T(P(a + w / 2, y + .55, z)), mat('mat', '#4b4238', 1, tex='dirty_carpet', size=.6, tint=.7, bump=1, soft=0), -.42, .42, -.26, .26, 0, .016, .006); put(model('potted_plant_02', center=True), T(P(a - .42, y + .42, z)), .8)
    for x in (a - .3, a + w + .22): box(T(P(x, y + .06, FL + 1.75)), DARK(), -.045, .045, -.05, .05, -.13, .13, .006); box(T(P(x, y + .062, FL + 1.75)), mat('sconce', '#ffd9a0', .5, emit=9, soft=0), -.03, .03, -.052, .03, -.132, .132, 0); light(P(x, y + .16, FL + 1.75), 5 if D['sun'][1] > .35 else 14, '#ffca8a', .05)
back = next((d for d in D['openings'] if d.get('glass') and not d.get('gate') and not d['v'] and d['at'] < HOUSE['h'] / 2 and not d['floor']), None)
if back and OZ + back['at'] + ph / 2 > 2.4:
    m = back['pos'] + back['width'] / 2; mine = any(i['room'] == 'out' and i['x'] < m + 2.8 and i['x'] + i['w'] > m - 2.8 and i['y'] < back['at'] and i['y'] + i['h'] > back['at'] - 3 for i in D['items'])  # garden furniture the person chose goes first
    mine or put(model('outdoor_table_chair_set_01'), T(P(m, back['at'] - 1.55, FL - .05)) @ Rz(.5))
    for e in () if mine else (-1, 1):
        q = T(P(m + e * (min(HOUSE['w'], back['width'] + 2.2) / 2 - .25), back['at'] - .75, FL - .05)) @ Rz(math.pi / 2); put(model('planter_box_02', center=True), q, (.8, .8, .85)); box(q, mat('soil', '#4a3a2c', 1, tex='gravel_concrete', size=1.2, tint=.7, bump=.9, soft=0), -.45, .45, -.15, .15, .1, .31, .002)
        for k in range(6): put(model('periwinkle_plant', r'0[12]_LOD2$') if k % 3 else model('fern_02', 'fern_02_b$', center=True), q @ T((-.38 + k * .15, rnd.uniform(-.04, .04), .3)) @ Rz(rnd.random() * 6), rnd.uniform(.75, .95) * (1 if k % 3 else .6))
for x, z, w, h, a in ((-pw / 2 - 14, -4, 10, 9, '#d9cfbd'), (pw / 2 + 14, -3, 11, 9, '#c9cdc9'), (-8, ph / 2 + 24, 12, 9, '#d5c9b8'), (12, ph / 2 + 25, 11, 9, '#cfd3d2')):  # quiet neighbors
    if VIEW and hides(x, z, 9): continue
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
co.location = P(CAM['x'], CAM['y'], CAM['h'] + (0 if OUTSIDE else FL + CAM['floor'] * UP)); level = not TOUR and abs(CAM['pitch']) < .26; co.rotation_euler = (math.pi / 2 + (0 if level else CAM['pitch']), 0, CAM['yaw'])
if level: cam.shift_y = math.tan(CAM['pitch']) / (2 * math.tan(math.radians(CAM['fov']) / 2))  # walls stay upright, like with a real architecture lens
if VIEW:  # exactly the camera of the 3D view
    e = VIEW['m']; level = False; cam.shift_y = 0; co.matrix_world = Matrix(((e[0], e[4], e[8], e[12]), (-e[2], -e[6], -e[10], -e[14]), (e[1], e[5], e[9], e[13]), (0, 0, 0, 1)))
if CLIP:  # the house is open: everything behind the cut is invisible, cut walls turn dark
    walls = {q['name'] for q in D['meshes'] if q['name'] not in ('glass', 'ffmist')} | {n for n in mats if n.startswith(('cab', 'vanity', 'wardrobe'))}; stay = {'lawn', 'far', 'walk', 'road', 'line', 'soil'}
    for m in list(bpy.data.materials):
        if not m.node_tree or m.name in stay: continue
        N, L = m.node_tree.nodes, m.node_tree.links; o = next((n for n in N if n.type == 'OUTPUT_MATERIAL' and n.is_active_output), None)
        if not o or not o.inputs[0].links: continue
        top = o.inputs[0].links[0].from_socket; g = N.new('ShaderNodeNewGeometry')
        if m.name in walls: b, x = N.new('ShaderNodeBsdfDiffuse'), N.new('ShaderNodeMixShader'); b.inputs[0].default_value = rgb('#23272e'); L.new(g.outputs['Backfacing'], x.inputs[0]); L.new(top, x.inputs[1]); L.new(b.outputs[0], x.inputs[2]); top = x.outputs[0]
        v, c, t, x = N.new('ShaderNodeVectorMath'), N.new('ShaderNodeMath'), N.new('ShaderNodeBsdfTransparent'), N.new('ShaderNodeMixShader'); v.operation = 'DOT_PRODUCT'; v.inputs[1].default_value = (CLIP[0], -CLIP[2], CLIP[1]); L.new(g.outputs['Position'], v.inputs[0]); c.operation = 'LESS_THAN'; c.inputs[1].default_value = -CLIP[3]; L.new(v.outputs['Value'], c.inputs[0]); L.new(c.outputs[0], x.inputs[0]); L.new(top, x.inputs[1]); L.new(t.outputs[0], x.inputs[2]); L.new(x.outputs[0], o.inputs[0])
R = scene.render; R.engine = 'CYCLES'; C = scene.cycles
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try: pr.compute_device_type = kind; pr.get_devices()
        except TypeError: continue
        if any(d.type == kind for d in pr.devices):
            for d in pr.devices: d.use = d.type == kind
            C.device = 'GPU'; C.denoiser = 'OPTIX' if kind == 'OPTIX' else 'OPENIMAGEDENOISE'; break
except Exception as e: print('no graphics card:', e)
C.use_denoising = True; C.denoiser = 'OPENIMAGEDENOISE'; C.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; C.max_bounces = 10; C.diffuse_bounces = 5; C.transparent_max_bounces = 64 if CLIP else 24; C.sample_clamp_indirect = 6; C.caustics_reflective = C.caustics_refractive = False; C.use_adaptive_sampling = True; C.adaptive_threshold = .05 if TOUR else .012; R.use_persistent_data = True
V = scene.view_settings; V.view_transform = 'AgX'; V.look = 'AgX - Medium High Contrast'; I = R.image_settings; V.use_white_balance = not OUTSIDE; V.white_balance_temperature = 5500; W, H = 1920, 1200

def expose(out, wide=False):
    """A small first photo tells how bright the real one must be, like a camera does."""
    tmp = str(Path(OUT).with_suffix('.exr')); R.resolution_x, R.resolution_y = (192, 96) if wide else (192, 120); C.samples = 48; I.file_format = 'OPEN_EXR'; R.filepath = tmp; bpy.ops.render.render(write_still=True)
    q = bpy.data.images.load(tmp); q.colorspace_settings.name = 'Non-Color'; a = array('f', [0]) * len(q.pixels); q.pixels.foreach_get(a); bpy.data.images.remove(q); Path(tmp).unlink(); lum = sorted(.2126 * a[k] + .7152 * a[k + 1] + .0722 * a[k + 2] for k in range(0, len(a), 4))
    logs = [math.log2(max(v, 1e-4)) for v in lum[len(lum) // 20: -len(lum) // 12]]; mean = 2 ** (sum(logs) / len(logs)); V.exposure = max(-6, min(9, math.log2((.27 if CLIP else .165 if out else .33) / mean))); b2.inputs[1].default_value = max(.05, min(40, (1.7 if out else 6) * 2 ** -V.exposure * .55)); V.white_balance_temperature = 7600 if out else 5500; V.use_white_balance = not out or V.exposure > .5; print('light', mean, 'exposure', V.exposure)


def shoot(path, w, h, samples):
    I.file_format = 'JPEG'; I.quality = 93; R.filepath = path; R.resolution_x, R.resolution_y = w, h; C.samples = samples; bpy.ops.render.render(write_still=True)


if TOUR:  # one photo all the way around from every stop
    cam.type = 'PANO'; setattr(cam if hasattr(cam, 'panorama_type') else cam.cycles, 'panorama_type', 'EQUIRECTANGULAR'); n = len(TOUR)
    for k, s in enumerate(TOUR):
        step(30 + int(68 * k / n), f"Room {k + 1} of {n}: {s['name']}"); co.location = P(s['x'], s['y'], s['h'] + (0 if s.get('out') else FL + s['floor'] * UP)); co.rotation_euler = (math.pi / 2, 0, s['yaw']); expose(bool(s.get('out')), True); shoot(OUT.replace('.jpg', f'-{k}.jpg'), *((2048, 1024, 48) if QUICK else (6144, 3072, 96)))
else:
    SHAPE = 0 if TOUR else (VIEW or CAM).get('aspect'); SHAPE and (lambda k: globals().update(W=int(1520 * k), H=int(1520 / k)))(max(.6, min(2.2, SHAPE)) ** .5)
    step(34, 'Measuring the light…'); expose(OUTSIDE); step(40, 'Following the light…'); shoot(OUT, *((W // 2, H // 2, 96) if QUICK else (W, H, 640 if D.get('fine') else 256)))
step(99, 'Saving…')
