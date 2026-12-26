"""Models the car once and saves it in car.blend (photos) and ../js/carshape.js (the 3D view).
blender -b --factory-startup -Y -P car.py -- [picture folder]
The car looks along +Y, stands on z = 0 and is centered on x = 0, y = 0."""
import base64, json, math, sys
from array import array
from pathlib import Path
import bmesh, bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
HERE = Path(__file__).resolve().parent; bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; C = S.collection
T, R = Matrix.Translation, Matrix.Rotation

def look(name, color, rough, metal=0, coat=0, emit=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; c = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]; b.inputs['Base Color'].default_value = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .02; m.diffuse_color = c + [1]
    if emit: b.inputs['Emission Color'].default_value = b.inputs['Base Color'].default_value; b.inputs['Emission Strength'].default_value = emit
    return m
M = {n: look('car_' + n, *a) for n, a in dict(paint=('#c3c9ce', .3, .35, 1), glass=('#0a0d10', .03, 0, 1), trim=('#15171a', .5), gloss=('#08090a', .12, 0, 1), tire=('#121314', .85), rim=('#a9aeb3', .25, 1), dark=('#050506', .7), red=('#6b0508', .07, 0, 1, .05), glow=('#d0161a', .1, 0, 1, .6), amber=('#b2560c', .1, 0, 1), lamp=('#2b3036', .05, .3, 1), led=('#f4f8ff', .1, 0, 1, 1.6), chrome=('#d5d9dc', .08, 1), plate=('#e9e9e4', .4)).items()}

def obj(name, me, m): o = bpy.data.objects.new(name, me); C.objects.link(o); me.materials.clear(); me.materials.append(M[m]); return o
def bake(o):
    g = bpy.context.evaluated_depsgraph_get(); g.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(g)); o.modifiers.clear(); o.data = me; return o
def spline(P, x):
    """A smooth line through the points that never overshoots."""
    if x <= P[0][0]: return P[0][1]
    if x >= P[-1][0]: return P[-1][1]
    h = [b[0] - a[0] for a, b in zip(P, P[1:])]; d = [(b[1] - a[1]) / k for a, b, k in zip(P, P[1:], h)]; t = [d[0]] + [0 if p * q <= 0 else 2 * p * q / (p + q) for p, q in zip(d, d[1:])] + [d[-1]]
    i = next(k for k in range(len(h)) if x <= P[k + 1][0]); u = (x - P[i][0]) / h[i]; return (2 * u**3 - 3 * u * u + 1) * P[i][1] + (u**3 - 2 * u * u + u) * h[i] * t[i] + (3 * u * u - 2 * u**3) * P[i + 1][1] + (u**3 - u * u) * h[i] * t[i + 1]

# ---- the body: half outlines from tail to nose, made smooth
#      y      bottom belt   top   half width: middle, belt, top
ST = [(-2.13, .40, .80, .84, .70, .66, .50),
      (-2.09, .31, .88, .95, .80, .745, .56),
      (-1.98, .255, .955, 1.10, .858, .80, .60),
      (-1.84, .235, .985, 1.30, .885, .835, .605),
      (-1.66, .23, .99, 1.445, .897, .85, .605),
      (-1.40, .23, .985, 1.505, .90, .855, .605),
      (-1.00, .23, .975, 1.54, .90, .855, .61),
      (-.45, .23, .965, 1.55, .90, .855, .615),
      (.05, .23, .955, 1.525, .90, .855, .61),
      (.36, .23, .95, 1.455, .90, .855, .60),
      (.66, .23, .945, 1.28, .90, .853, .62),
      (.95, .23, .94, 1.09, .90, .85, .66),
      (1.12, .23, .935, 1.018, .90, .846, .69),
      (1.40, .235, .905, .985, .896, .832, .67),
      (1.72, .24, .845, .93, .87, .79, .62),
      (1.94, .25, .765, .855, .81, .715, .54),
      (2.07, .29, .67, .755, .72, .62, .45),
      (2.13, .36, .60, .67, .62, .53, .38)]
def ring(s):
    y, b, k, t, w, wk, wt = s; g = max(0, min(1, (t - k - .1) / .3)); m = b + (k - b) * .52
    return [(.30, b), (w - .13, b + .005), (w - .035, b + .055), (w - .004, b + (m - b) * .55), (w, m), (w - .012, m + (k - m) * .62), (wk + .008, k - .012), (wk - .022, k + .012), (wk - .022 + (wt - wk + .022) * .5 + .018 * g, k + (t - k) * .5 + .02 * g), (wt + .028, t - .055 * g - .012), (wt - .07, t - .008), (wt * .45, t + .012)], y
b = bmesh.new(); rows = []
for s in ST:
    p, y = ring(s); rows.append([b.verts.new((x, y, z)) for x, z in p] + [b.verts.new((-x, y, z)) for x, z in reversed(p)])
n = len(rows[0])
for A, B in zip(rows, rows[1:]):
    for i in range(n): b.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
for A in (rows[0], rows[-1]):
    for i in range(n // 2 - 1): b.faces.new((A[i], A[i + 1], A[n - 2 - i], A[n - 1 - i]))
bmesh.ops.recalc_face_normals(b, faces=b.faces); me = bpy.data.meshes.new('body'); b.to_mesh(me); b.free(); body = obj('body', me, 'paint')
q = body.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = 4; bake(body); body.data.shade_smooth()
skin = body.copy(); skin.data = body.data.copy(); C.objects.link(skin); TREE = BVHTree.FromPolygons([v.co for v in skin.data.vertices], [p.vertices[:] for p in skin.data.polygons])
def hit(p, d): return TREE.ray_cast(Vector(p), Vector(d))[0]
W = lambda y, z: (hit((2, y, z), (-1, 0, 0)) or Vector((.85, 0, 0))).x

# ---- cutting: every panel, window and lamp is a real piece with a real gap
def rnd(P, r=.05, k=6):
    """Rounds the corners of an outline."""
    out = []
    for i, p in enumerate(P):
        a, c, e = Vector(P[i - 1]), Vector(p), Vector(P[(i + 1) % len(P)]); q = min(r, (a - c).length * .45, (e - c).length * .45); u, v = c + (a - c).normalized() * q, c + (e - c).normalized() * q
        for j in range(k + 1): t = j / k; out.append(tuple(u * (1 - t) ** 2 + c * 2 * t * (1 - t) + v * t * t))
    return out
def grow(P, d):
    s = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(P, P[1:] + P[:1])); s = 1 if s > 0 else -1; out = []
    for i in range(len(P)):
        a, c, e = Vector(P[i - 1]), Vector(P[i]), Vector(P[(i + 1) % len(P)]); u, v = c - a, e - c
        if u.length < 1e-6 or v.length < 1e-6: out.append(tuple(c)); continue
        m = Vector((u.y, -u.x)).normalized() + Vector((v.y, -v.x)).normalized(); m = m.normalized() if m.length > 1e-6 else Vector((u.y, -u.x)).normalized(); out.append(tuple(c + m * d * s))
    return out
def prism(P, lo, hi, way):
    """An outline pushed along one axis. way: side (y, z), end (x, z), top (x, y)."""
    f = {'side': lambda p, h: (h, p[0], p[1]), 'end': lambda p, h: (p[0], h, p[1]), 'top': lambda p, h: (p[0], p[1], h)}[way]; b = bmesh.new(); A = [b.verts.new(f(p, lo)) for p in P]; B = [b.verts.new(f(p, hi)) for p in P]; k = len(P)
    b.faces.new(A); b.faces.new(B)
    for i in range(k): b.faces.new((A[i], A[(i + 1) % k], B[(i + 1) % k], B[i]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces); me = bpy.data.meshes.new('cut'); b.to_mesh(me); b.free(); return obj('cut', me, 'dark')
def cut(o, c, how):
    was, n = o.data, len(o.data.polygons); m = o.modifiers.new('b', 'BOOLEAN'); m.object = c; m.operation = how; m.solver = 'EXACT'; m.material_mode = 'TRANSFER' if how == 'DIFFERENCE' else 'INDEX'; bake(o)
    if o.name == 'body' and how == 'DIFFERENCE' and len(o.data.polygons) < n * .6: print('LOST', o.name, n, len(o.data.polygons), [tuple(round(x, 2) for x in v.co) for v in list(c.data.vertices)[:2]]); o.data = was
parts = []
def piece(name, m, P, lo, hi, way, gap=.004, inset=0, src=None):
    """Takes a piece out of the body and puts it back in its own material, a little smaller."""
    src = src or body; big = prism(P, lo, hi, way); small = prism(grow(P, -gap), lo, hi, way); o = src.copy(); o.data = src.data.copy(); C.objects.link(o); cut(o, small, 'INTERSECT'); o.data.materials.clear(); o.data.materials.append(M[m]); o.name = name
    if inset:
        for v in o.data.vertices: v.co.x *= 1 - inset
    cut(src, big, 'DIFFERENCE'); [bpy.data.objects.remove(x) for x in (big, small)]; parts.append(o); return o
def seam(P, lo, hi, way, w=.0055):
    """A thin gap between two panels, along a line."""
    P = [Vector(p) for p in P]; L = []; Q = []
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(0, i - 1)]).normalized(); m = Vector((-d.y, d.x)) * w / 2; L.append(tuple(p + m)); Q.append(tuple(p - m))
    c = prism(L + Q[::-1], lo, hi, way); cut(body, c, 'DIFFERENCE'); bpy.data.objects.remove(c)
def curve(P, k=8):
    """A flowing line through a few points."""
    P = [Vector(p) for p in P]; out = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for j in range(k): t = j / k; out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)))
    return out + [tuple(P[-1])]

AX = (-1.30, 1.34); WR = .335; circle = lambda y, z, r, k=64: [(y + r * math.cos(2 * math.pi * i / k), z + r * math.sin(2 * math.pi * i / k)) for i in range(k)]
for s in (1, -1):
    for a in AX: c = prism(circle(a, WR, .385), s * .56, s * 1.2, 'side'); cut(body, c, 'DIFFERENCE'); bpy.data.objects.remove(c)
    # side glass: one dark band with three panes in it
    band = curve([(.99, 1.0), (.72, 1.2), (.40, 1.395), (.05, 1.46), (-.45, 1.48), (-1.0, 1.465), (-1.36, 1.415), (-1.62, 1.30), (-1.70, 1.17)], 6) + [(-1.62, 1.065), (-1.30, 1.03), (-.3, 1.01)]
    o = piece('band', 'gloss', band, s * .45, s * 1.2, 'side', .002)
    for P in ([(.80, 1.045), (.44, 1.33), (.05, 1.428), (-.25, 1.443), (-.25, 1.04)], [(-.34, 1.04), (-.34, 1.445), (-.75, 1.44), (-1.08, 1.42), (-1.20, 1.06)], [(-1.27, 1.065), (-1.15, 1.415), (-1.36, 1.38), (-1.57, 1.27), (-1.62, 1.17), (-1.56, 1.09)]):
        piece('pane', 'glass', rnd(P, .035), s * .45, s * 1.2, 'side', .003, .004, src=o)
# windshield and rear window
piece('front glass', 'glass', rnd([(-.70, 1.045), (.70, 1.045), (.565, 1.455), (-.565, 1.455)], .06), .2, 1.6, 'end', .005)
r = piece('rear band', 'gloss', rnd([(-.655, 1.075), (.655, 1.075), (.56, 1.455), (-.56, 1.455)], .07), -2.3, -1.45, 'end', .003); piece('rear glass', 'glass', rnd([(-.60, 1.105), (.60, 1.105), (.515, 1.405), (-.515, 1.405)], .05), -2.3, -1.45, 'end', .002, src=r)
# lamps
piece('tail bar', 'red', rnd([(-.80, .855), (.80, .855), (.80, .895), (-.80, .895)], .015), -2.3, -1.95, 'end', .003)
for s in (1, -1):
    o = piece('tail', 'red', rnd([(s * .47, .80), (s * .95, .80), (s * .95, .955), (s * .70, .955), (s * .55, .92)], .03), -2.3, -1.80, 'end', .004); piece('glow', 'glow', rnd([(s * .52, .815), (s * .95, .815), (s * .95, .835), (s * .52, .835)], .006), -2.3, -1.8, 'end', .001, src=o)
    o = piece('head', 'lamp', rnd([(s * .42, .635), (s * .95, .675), (s * .95, .80), (s * .64, .765), (s * .44, .705)], .025), 1.70, 2.3, 'end', .004); piece('led', 'led', [(s * .455, .690), (s * .64, .744), (s * .95, .776), (s * .95, .760), (s * .645, .728), (s * .455, .674)], 1.7, 2.3, 'end', .001, src=o)
    for x in (.56, .665): piece('eye', 'led', [(s * p[0], p[1]) for p in circle(x, .665 + (x - .56) * .22, .021, 24)], 1.7, 2.3, 'end', .001, src=o)
    piece('fog', 'gloss', rnd([(s * .52, .38), (s * .75, .40), (s * .72, .54), (s * .56, .50)], .03), 1.8, 2.3, 'end', .004); piece('reflector', 'red', rnd([(s * .52, .455), (s * .74, .455), (s * .74, .485), (s * .52, .485)], .01), -2.3, -1.9, 'end', .002)
piece('grille', 'trim', rnd([(-.42, .385), (.42, .385), (.50, .57), (-.50, .57)], .04), 1.8, 2.3, 'end', .004); piece('grille top', 'gloss', rnd([(-.375, .622), (.375, .622), (.395, .69), (-.395, .69)], .02), 1.8, 2.3, 'end', .003)
piece('plate bay', 'trim', rnd([(-.30, .60), (.30, .60), (.32, .765), (-.32, .765)], .03), -2.3, -1.95, 'end', .003)
# dark sills and bumpers, all the way around
piece('sill', 'trim', [(-1.2, -2.4), (1.2, -2.4), (1.2, 2.4), (-1.2, 2.4)], .1, .345, 'top', .003)
# doors, hood, tailgate and fuel door
for s in (1, -1):
    seam(curve([(.93, .985), (.90, .80), (.885, .60), (.87, .36)]), s * .75, s * 1.2, 'side'); seam([(-.295, 1.03), (-.295, .7), (-.31, .36)], s * .75, s * 1.2, 'side'); seam(curve([(-1.23, 1.05), (-1.20, .95), (-1.0, .76), (-.885, .60), (-.86, .36)]), s * .75, s * 1.2, 'side')
    seam([(.87, .385), (-.87, .385)], s * .75, s * 1.2, 'side', .004); piece('fuel', 'paint', rnd([(-1.50, .815), (-1.50, .935), (-1.64, .935), (-1.64, .815)], .025), .7, 1.2, 'side', .002) if s > 0 else None
    seam(curve([(s * .80, 1.0), (s * .76, 1.35), (s * .69, 1.72), (s * .55, 1.93)]), .72, 1.2, 'top'); seam(curve([(s * .69, .795), (s * .665, .70), (s * .62, .60), (s * .57, .53)]), -2.3, -1.88, 'end')
seam(curve([(-.55, 1.93), (-.3, 1.995), (0, 2.01), (.3, 1.995), (.55, 1.93)]), .6, 1.2, 'top'); seam([(-.57, .53), (.57, .53)], -2.3, -1.9, 'end')
# keep the smooth light of the uncut skin on every piece
for o in [body, *parts]:
    m = o.modifiers.new('n', 'DATA_TRANSFER'); m.object = skin; m.use_loop_data = True; m.data_types_loops = {'CUSTOM_NORMAL'}; m.loop_mapping = 'POLYINTERP_NEAREST'; m.max_distance = .02; m.use_max_distance = True
    vg = o.vertex_groups.new(name='skin'); on = [v.index for v in o.data.vertices if (lambda h: h[0] and h[3] < .0008)(TREE.find_nearest(v.co))]; vg.add(on, 1, 'REPLACE'); o.data.shade_smooth()
    e = {v for v in on}; [p.__setattr__('use_smooth', all(v in e for v in p.vertices)) for p in o.data.polygons]

# ---- wheels
def spin(P, m, name, k=64):
    b = bmesh.new(); L = [[b.verts.new((x, r * math.cos(2 * math.pi * i / k), r * math.sin(2 * math.pi * i / k))) for x, r in P] for i in range(k)]
    for i in range(k):
        for j in range(len(P) - 1): b.faces.new((L[i][j], L[i][j + 1], L[(i + 1) % k][j + 1], L[(i + 1) % k][j]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces); me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); o = obj(name, me, m); me.shade_smooth(); return o
def box(lo, hi, m, name, bev=.004, at=None):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); [setattr(v, 'co', Vector([(lo[k] + hi[k]) / 2 + v.co[k] * (hi[k] - lo[k]) for k in range(3)])) for v in b.verts]
    if bev: bmesh.ops.bevel(b, geom=b.edges, offset=bev, segments=3, affect='EDGES')
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); me.shade_smooth(); o = obj(name, me, m); o.matrix_world = at or Matrix(); return o
def blade(a, w0, w1, x0, x1, r0, r1):
    """One spoke, wide at the hub, curved to the rim."""
    P = [(w0, r0), (w0 * .72, r0 + (r1 - r0) * .4), (w1, r1), (-w1, r1), (-w0 * .72, r0 + (r1 - r0) * .4), (-w0, r0)]; o = prism([(y, z) for y, z in P], x0, x1, 'side'); o.data.materials[0] = M['rim']; o.name = 'spoke'; m = o.modifiers.new('b', 'BEVEL'); m.width = .006; m.segments = 2; bake(o); o.data.transform(R(a, 4, 'X')); return o
hub = []
hub.append(spin([(-.10, .20), (-.105, .232), (-.108, .26), (-.112, .30), (-.10, .322), (-.075, .333), (-.03, WR), (.03, WR), (.075, .333), (.10, .322), (.112, .30), (.108, .26), (.103, .232), (.095, .222)], 'tire', 'tire'))
for x in (-.045, 0, .045): hub.append(spin([(x - .004, WR + .0006), (x - .004, WR - .006), (x + .004, WR - .006), (x + .004, WR + .0006)], 'dark', 'groove'))
hub += [spin([(.098, .236), (.104, .230), (.102, .222), (.085, .214), (.03, .208), (-.10, .205)], 'rim', 'rim'), spin([(.028, .05), (.028, .165), (.012, .165), (.012, .05)], 'chrome', 'disc'), spin([(-.02, 0), (-.02, .21)], 'dark', 'inside'), spin([(.088, 0), (.088, .026), (.080, .032), (.06, .036), (.02, .04)], 'rim', 'cap'), spin([(.0895, 0), (.0895, .020)], 'gloss', 'cap2')]
for i in range(5):
    a = 2 * math.pi * i / 5; hub += [blade(a + .17, .020, .013, .058, .086, .03, .222), blade(a - .17, .020, .013, .058, .086, .03, .222), spin([(.0, 0), (.084, 0), (.084, .007), (.05, .007)], 'chrome', 'nut', 12)]; hub[-1].data.transform(T((0, .048 * math.sin(a), .048 * math.cos(a))))
for s in (1, -1):
    for a in AX:
        for o in hub: q = o.copy(); q.data = o.data; C.objects.link(q); q.matrix_world = T((s * .782, a, WR)) @ (Matrix() if s > 0 else R(math.pi, 4, 'Z')) @ R(a * 2, 4, 'X'); parts.append(q)
        # dark arch lips that follow the body, and the wheel house behind the wheel
        b = bmesh.new(); L = []
        for i in range(49):
            t = math.radians(-14 + 208 * i / 48); y0, z0 = math.cos(t), math.sin(t); row = []
            for r, out in ((.379, -.05), (.379, .010), (.392, .016), (.420, .014), (.432, .002), (.432, -.03)): y, z = a + y0 * r, max(.24, WR + z0 * r); row.append(b.verts.new((s * (W(y, max(z, .30)) + out), y, z)))
            L.append(row)
        for A, B in zip(L, L[1:]):
            for i in range(5): b.faces.new((A[i], A[i + 1], B[i + 1], B[i]))
        bmesh.ops.recalc_face_normals(b, faces=b.faces); me = bpy.data.meshes.new('lip'); b.to_mesh(me); b.free(); me.shade_smooth(); parts.append(obj('lip', me, 'trim'))
[bpy.data.objects.remove(o) for o in hub]

# ---- small things: mirrors, handles, rails, plate, wiper, fin
for s in (1, -1):
    b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=40, v_segments=24, radius=1)
    for v in b.verts:
        k = v.co; p = 2.6; f = (abs(k.x) ** p + abs(k.y) ** p + abs(k.z) ** p) ** (-1 / p); v.co = Vector((k.x * f * .105, max(-.028, k.y * f * .075), k.z * f * (.068 + .01 * k.x * s)))
    me = bpy.data.meshes.new('mirror'); b.to_mesh(me); b.free(); me.shade_smooth(); o = obj('mirror', me, 'paint'); o.matrix_world = T((s * .975, .70, 1.075)); parts.append(o); parts.append(box((-.088, -.031, -.052), (.088, -.026, .052), 'chrome', 'mirror glass', .002, T((s * .975, .70, 1.075)))); parts.append(box((-.075, -.02, -.012), (.075, .02, .012), 'gloss', 'stalk', .008, T((s * .885, .715, 1.02)) @ R(s * -.35, 4, 'Y')))
    for y in (-.16, -1.02): x = W(y, .865); parts.append(box((-.012, -.095, -.013), (.012, .095, .013), 'paint', 'handle', .009, T((s * (x + .016), y, .872)))); parts.append(box((-.004, -.07, -.024), (.004, .07, .018), 'dark', 'cup', .003, T((s * (x - .001), y, .868))))
    b = bmesh.new(); L = []
    for i in range(41):
        y = -1.45 + 1.62 * i / 40; z = hit((s * .60, y, 3), (0, 0, -1)).z + .032 * math.sin(math.pi * min(1, min(i, 40 - i) / 5) / 2); L.append([b.verts.new((s * .60 + .012 * math.cos(t), y, z + .011 * math.sin(t))) for t in [2 * math.pi * j / 12 for j in range(12)]])
    for A, B in zip(L, L[1:]):
        for j in range(12): b.faces.new((A[j], A[(j + 1) % 12], B[(j + 1) % 12], B[j]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces); me = bpy.data.meshes.new('rail'); b.to_mesh(me); b.free(); me.shade_smooth(); parts.append(obj('rail', me, 'gloss'))
Y = lambda z, x=0, d=1: hit((x, 3 * -d, z), (0, d, 0)).y
parts.append(box((-.245, Y(.68) - .012, .625), (.245, Y(.68) + .01, .74), 'plate', 'plate', .003)); parts.append(box((-.20, Y(.50, 0, -1) - .01, .445), (.20, Y(.50, 0, -1) + .012, .54), 'plate', 'plate2', .003))
p, q = hit((.03, -3, 1.10), (0, 1, 0)), hit((-.30, -3, 1.17), (0, 1, 0)); d = q - p; parts.append(box((-.007, -.012, 0), (.007, .006, d.length), 'trim', 'wiper', .003, T(p + Vector((0, -.012, .005))) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())); parts.append(box((-.03, -.025, -.02), (.03, .012, .02), 'trim', 'wiper foot', .008, T(p)))
z = hit((0, -1.30, 3), (0, 0, -1)).z; fin = prism([(-1.40, z - .02), (-1.39, z + .055), (-1.36, z + .06), (-1.18, z - .01)], -.018, .018, 'side'); fin.data.materials[0] = M['paint']; m = fin.modifiers.new('b', 'BEVEL'); m.width = .012; m.segments = 3; bake(fin); fin.data.shade_smooth(); parts.append(fin)
core = prism([(-1.9, .25), (1.85, .25), (1.85, .6), (-1.9, .6)], -.55, .55, 'side'); parts.append(core)
bpy.data.objects.remove(skin); parts.append(body)

# ---- one mesh per material
G = {}
for o in parts: G.setdefault(o.data.materials[0].name.split('.')[0], []).append(o)
out = []
for name, L in G.items():
    for o in L:
        if o.data.users > 1: o.data = o.data.copy()
        bake(o)
    with bpy.context.temp_override(active_object=L[0], selected_editable_objects=L, selected_objects=L, object=L[0]): bpy.ops.object.join()
    o = L[0]; o.data.transform(o.matrix_world); o.matrix_world = Matrix(); o.name = o.data.name = name; o.data.materials.clear(); o.data.materials.append(bpy.data.materials[name]); out.append(o); print(name, len(o.data.polygons))
bpy.data.libraries.write(str(HERE / 'car.blend'), set(out), compress=True); print('saved', (HERE / 'car.blend').stat().st_size)

# ---- a light version for the 3D view: positions in tenths of a millimeter and the smooth light, per material
BUDGET = dict(paint=5200, glass=700, gloss=1300, trim=1900, tire=1400, rim=2600, dark=700, chrome=700, red=420, glow=120, lamp=260, led=200, plate=40); J = {}
for o in out:
    k = o.name[4:]; n = sum(len(p.vertices) - 2 for p in o.data.polygons); q = o.copy(); q.data = o.data.copy(); C.objects.link(q); src = q.copy(); src.data = q.data.copy(); C.objects.link(src)
    if n > BUDGET.get(k, 500): m = q.modifiers.new('d', 'DECIMATE'); m.ratio = BUDGET.get(k, 500) / n; m.use_collapse_triangulate = True; m = q.modifiers.new('n', 'DATA_TRANSFER'); m.object = src; m.use_loop_data = True; m.data_types_loops = {'CUSTOM_NORMAL'}; m.loop_mapping = 'POLYINTERP_NEAREST'; bake(q)
    me = q.data; me.calc_loop_triangles(); seen, P, N, I = {}, array('h'), array('b'), array('H')
    for t in me.loop_triangles:
        for v, l in zip(t.vertices, t.loops):
            c, w = me.vertices[v].co, me.corner_normals[l].vector; key = (round(c.x * 1e4), round(c.z * 1e4), round(-c.y * 1e4), round(w.x * 60), round(w.z * 60), round(-w.y * 60))
            if key not in seen: seen[key] = len(seen); P.extend(key[:3]); N.extend(key[3:])
            I.append(seen[key])
    J[k] = [base64.b64encode(a.tobytes()).decode() for a in (P, N, I)]; print('light', k, len(I) // 3, len(seen)); [bpy.data.objects.remove(x) for x in (q, src)]
(HERE.parent / 'js/carshape.js').write_text('// The car for the 3D view, made by render/car.py. Per material: points (0.1 mm), directions, triangles.\nexport const CAR_SHAPE = ' + json.dumps(J, separators=(',', ':')) + ';\n', encoding='utf8'); print('js', (HERE.parent / 'js/carshape.js').stat().st_size)

if '--' in sys.argv and len(sys.argv) > sys.argv.index('--') + 1:
    D = Path(sys.argv[-1]); f = bpy.data.meshes.new('f'); f.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)]); obj('f', f, 'tire').data.materials[0] = look('floor', '#8a8a86', .8)
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; e = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(str(next((HERE / 'assets/kloofendal_48d_partly_cloudy_puresky').rglob('*.hdr'), None) or next((HERE / 'assets/kloofendal_48d_partly_cloudy_puresky').rglob('*.exr')))); w.node_tree.links.new(e.outputs[0], w.node_tree.nodes['Background'].inputs[0])
    S.render.engine = 'CYCLES'; S.cycles.samples = 48; S.cycles.use_denoising = True; S.render.resolution_x, S.render.resolution_y = 960, 540; S.view_settings.view_transform = 'AgX'
    p = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try: p.compute_device_type = kind; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]; S.cycles.device = 'GPU'; break
        except Exception: pass
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); C.objects.link(c); S.camera = c; c.data.angle = math.radians(34)
    for i, at in enumerate([(-4.6, -6.2, 1.7), (4.6, 6.2, 1.6), (8.2, 0, 1.2), (-1.2, -7, 3.4)]): c.location = at; c.rotation_euler = (Vector((0, 0, .72)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = str(D / f'{i}.png'); bpy.ops.render.render(write_still=True)
