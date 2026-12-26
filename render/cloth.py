"""Makes the cushions, pillow and blanket once with Blender's cloth simulation and saves them in soft.blend.
blender -b --factory-startup -Y -P cloth.py -- [picture.png]"""
import math, random, sys
from pathlib import Path
import bmesh, bpy
from mathutils import Vector
HERE = Path(__file__).resolve().parent; bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.gravity = (0, 0, 0)
def run(o, frames):
    for f in range(1, frames + 1): S.frame_set(f)
    g = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(g)); o.modifiers.clear(); o.data = me; me.shade_smooth(); return o
def cushion(name, w, d, h, press, shrink, seam, cuts=46, frames=34):
    """A sewn box or bag, blown up a little from inside, so creases run to the seams."""
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); n = [cuts, max(6, int(cuts * d / w)), max(2, int(cuts * h / w))]
    for a in range(3): e = [x for x in b.edges if abs((x.verts[0].co - x.verts[1].co)[a]) > .5 and x.calc_length() < 1.01]; bmesh.ops.subdivide_edges(b, edges=e, cuts=n[a], use_grid_fill=True)
    rnd = random.Random(name)
    for v in b.verts: v.co = Vector((v.co.x * w, v.co.y * d, v.co.z * h)) + Vector([rnd.uniform(-1, 1) * .0015 for _ in range(3)])
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    rim = o.vertex_groups.new(name='rim'); rim.add([v.index for v in me.vertices if abs(abs(v.co.z) - h / 2) < .004 and (abs(abs(v.co.x) - w / 2) < .006 or abs(abs(v.co.y) - d / 2) < .006)], 1, 'REPLACE')
    c = o.modifiers.new('c', 'CLOTH').settings; c.quality = 8; c.mass = .3; c.tension_stiffness = c.compression_stiffness = 25; c.shear_stiffness = 12; c.bending_stiffness = .25; c.use_pressure = True; c.uniform_pressure_force = press; c.shrink_min = shrink; c.vertex_group_shrink = 'rim'; c.shrink_max = seam; c.air_damping = 6; c.effector_weights.gravity = 0
    run(o, frames); lo = [min(v.co[k] for v in o.data.vertices) for k in range(3)]; hi = [max(v.co[k] for v in o.data.vertices) for k in range(3)]
    for v in o.data.vertices: v.co = Vector([(v.co[k] - (lo[k] + hi[k]) / 2) / (hi[k] - lo[k]) for k in range(3)])
    print(name, [round(hi[k] - lo[k], 3) for k in range(3)], len(o.data.vertices)); return o
def blanket(name, w, d, h, over):
    """Falls over a mattress and hangs down on both sides and at the foot."""
    S.gravity = (0, 0, -9.81); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=(w, d, h), verts=b.verts); bmesh.ops.bevel(b, geom=b.edges, offset=.06, segments=5, affect='EDGES'); me = bpy.data.meshes.new('bed'); b.to_mesh(me); b.free(); bed = bpy.data.objects.new('bed', me); S.collection.objects.link(bed); bed.location.z = -h / 2; k = bed.modifiers.new('k', 'COLLISION'); bed.collision.thickness_outer = .012; bed.collision.cloth_friction = 30
    W, D, nx, ny = w + 2 * over, d * .74 + over, 84, 70; y0 = -d / 2 - over; rnd = random.Random(4); v = [((x / nx - .5) * W, y0 + y / ny * D, .05 + .01 * math.sin(x * .21 + y * .13) + .008 * math.sin(y * .27 - x * .09)) for y in range(ny + 1) for x in range(nx + 1)]; f = [(y * (nx + 1) + x, y * (nx + 1) + x + 1, (y + 1) * (nx + 1) + x + 1, (y + 1) * (nx + 1) + x) for y in range(ny) for x in range(nx)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); m = o.modifiers.new('c', 'CLOTH'); c = m.settings; c.quality = 7; c.mass = .45; c.tension_stiffness = c.compression_stiffness = 20; c.bending_stiffness = 9; c.shrink_min = -.004; c.air_damping = 2; m.collision_settings.distance_min = .012; m.collision_settings.use_self_collision = True; m.collision_settings.self_distance_min = .012; run(o, 80)
    q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .022; q.offset = 1; z = o.modifiers.new('u', 'SUBSURF'); z.levels = z.render_levels = 1; o.modifiers.new('d', 'DECIMATE').ratio = .5; g = bpy.context.evaluated_depsgraph_get(); g.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(g)); o.modifiers.clear(); o.data = me; me.shade_smooth(); bpy.data.objects.remove(bed)
    for u in me.vertices: u.co.x /= w; u.co.y /= d
    print(name, len(me.vertices)); return o
L = [cushion('seat', .8, .75, .16, 1.6, -.01, .05), cushion('back', .8, .52, .15, 2.6, -.03, .07), cushion('pillow', .7, .46, .03, 5., -.02, .09)]; S.frame_set(1); L.append(blanket('blanket', 1.6, 2., .5, .34))
bpy.data.libraries.write(str(HERE / 'soft.blend'), set(L), compress=True); print('saved', (HERE / 'soft.blend').stat().st_size)
if '--' in sys.argv and sys.argv[-1].endswith('.png'):
    m = bpy.data.materials.new('m'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.5, .5, .48, 1)
    for k, o in enumerate(L): o.data.materials.clear(); o.data.materials.append(m); o.location = (k * 1.15 - 1.6, 0, 0); o.scale = [(.8, .75, .17), (.8, .55, .2), (.7, .46, .17), (.8, 1., .5)][k]
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(c); S.camera = c; c.location = (.3, -4, 2.6); c.rotation_euler = (math.radians(58), 0, 0); c.data.angle = math.radians(58); s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); s.data.energy = 3; s.rotation_euler = (1.1, .2, .9); S.collection.objects.link(s); w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = .25; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); S.world = w; S.render.engine = 'CYCLES'; S.cycles.samples = 48; S.render.resolution_x, S.render.resolution_y = 1400, 700; S.render.filepath = sys.argv[-1]; bpy.ops.render.render(write_still=True)
