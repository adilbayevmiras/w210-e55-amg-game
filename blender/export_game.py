"""Rig the real W210 model for the game and export a GLB.
Nodes: Car > Body(pivot at CG) > [static meshes, Door_LF/LR/RF/RR, Trunk, Steer], Wheel_XX_steer > Wheel_XX_spin.
Car front = +X, ground z = 0 (glTF converts to Y-up)."""
import bpy, re, math
import numpy as np
from mathutils import Vector, Matrix

bpy.ops.wm.open_mainfile(filepath='/home/claude/w210_real.blend')
sc = bpy.context.scene
for o in list(bpy.data.objects):
    if o.type in ('LIGHT', 'LIGHT_PROBE', 'CAMERA') or o.name.startswith(('sb_', 'floor')):
        bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()

meshes = [o for o in bpy.data.objects if o.type == 'MESH']
# bake all mesh transforms: make every mesh a root object with world transform applied
for o in meshes:
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
for o in list(bpy.data.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()
for o in meshes:
    o.data = o.data.copy() if o.data.users > 1 else o.data
    o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)

def empty(name, loc=(0, 0, 0), parent=None, rot=None, world=False):
    """world=True: loc is given in world space and converted into the parent's space."""
    e = bpy.data.objects.new(name, None); sc.collection.objects.link(e)
    if parent:
        e.parent = parent
        if world:
            bpy.context.view_layer.update()
            loc = tuple(parent.matrix_world.inverted() @ Vector(loc))
    e.location = loc
    if rot is not None: e.rotation_euler = rot
    return e

def bbox(objs):
    P = np.array([tuple(v.co) for o in objs for v in o.data.vertices])
    return P.min(0), P.max(0)

def attach(o, parent):
    """parent mesh o to an empty without moving it (mesh data is in world space)."""
    bpy.context.view_layer.update()
    inv = parent.matrix_world.inverted()
    o.data.transform(inv)
    o.parent = parent
    o.matrix_world = parent.matrix_world.copy()

car = empty('Car')
body = empty('Body', (0.21, 0.0, 0.52), car)

def group(prefix): return [o for o in meshes if o.name.startswith(prefix)]

# wheels
corners = {'FL': (1.540, 0.749), 'FR': (1.539, -0.749), 'RL': (-1.282, 0.749), 'RR': (-1.268, -0.749)}
WZ = 0.345
used = set()
for k, (cx, cy) in corners.items():
    st = empty(f'Wheel_{k}_steer', (cx, cy, WZ), car)
    sp = empty(f'Wheel_{k}_spin', (0, 0, 0), st)
    for o in meshes:
        if 'wheel' not in o.name.lower(): continue
        c = np.array([tuple(v.co) for v in o.data.vertices]).mean(0)
        if (c[0] - cx) ** 2 + (c[1] - cy) ** 2 > 0.15: continue
        attach(o, st if o.name.startswith('Mesheswheelwheel') else sp); used.add(o.name)

# doors: hinge on the front edge, outer side
for name, prefix in (('Door_LF', 'Meshesdoorlfok'), ('Door_RF', 'Meshesdoorrfok'), ('Door_LR', 'Meshesdoorlrok'), ('Door_RR', 'Meshesdoorrrok')):
    objs = [o for o in group(prefix) if o.name not in used]
    lo, hi = bbox(objs)
    side = 1 if 'L' in name[5] else -1
    hinge = (hi[0] - 0.03, (hi[1] - 0.06) if side > 0 else (lo[1] + 0.06), 0.5 * (lo[2] + hi[2]))
    d = empty(name, hinge, body, world=True)
    for o in objs: attach(o, d); used.add(o.name)
    print(name, 'hinge', [round(x, 3) for x in hinge], len(objs))

# trunk lid
objs = [o for o in meshes if o.name.startswith('Meshesbootok') and o.name not in used]
lo, hi = bbox(objs)
t = empty('Trunk', (hi[0] - 0.02, 0.0, hi[2] - 0.01), body, world=True)
for o in objs: attach(o, t); used.add(o.name)
print('Trunk hinge', round(hi[0], 3), round(hi[2], 3), len(objs))

# steering wheel: rotation axis = smallest principal component of its vertices
sw = group('Meshessteeringwheel')
P = np.array([tuple(v.co) for o in sw for v in o.data.vertices]); c = P.mean(0)
u, s, vt = np.linalg.svd(P - c, full_matrices=False)
ax = vt[2]
if ax[0] > 0: ax = -ax          # point toward the driver (rearwards)
z = Vector(ax).normalized(); x = Vector((0, 0, 1)).cross(z).normalized(); y = z.cross(x)
rot = Matrix((x, y, z)).transposed().to_euler()
stw = empty('Steer', tuple(c), body, rot, world=True)
for o in sw: attach(o, stw); used.add(o.name)
print('Steering axis', ax.round(3))

for o in meshes:
    if o.name not in used and o.parent is None: attach(o, body)

# paint material
p = bpy.data.materials.get('Paint1Mtl.004')
if p:
    print('paint ok')
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.name.startswith('sh'): bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.export_scene.gltf(filepath='/home/claude/game/car.glb', export_format='GLB', export_image_format='WEBP',
                          export_image_quality=82, export_apply=False, export_yup=True, export_extras=False,
                          export_cameras=False, export_lights=False)
print('EXPORTED')
def ext(objs, cond=lambda p: True):
    P = np.array([tuple(o.matrix_world @ v.co) for o in objs for v in o.data.vertices]); P = P[[cond(p) for p in P]]
    return P.min(0).round(3), P.max(0).round(3)
hl = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Meshesheadlights') and any((s.material and s.material.name.startswith('Meshesheadlights')) for s in o.material_slots)]
print('HEADLENS', ext(hl, lambda p: p[1] > 0))
tl = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Meshestaillights00011')]
print('TAILLENS', ext(tl, lambda p: p[1] > 0))
dr = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Meshesdoorlfok')]
print('MIRROR', ext(dr, lambda p: p[1] > 0.93))
