"""Rig the Mercedes-AMG GT3 Evo (VTX, CC BY-NC-SA 4.0) for the game: same node layout as the W210
Car > Body(pivot at CG) > [static meshes, Steer], Wheel_XX_steer > Wheel_XX_spin.  Front = +X, ground z = 0."""
import bpy, math, os
import numpy as np
from mathutils import Vector, Matrix
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/home/claude/gt3/src/scene.gltf')
sc = bpy.context.scene
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in meshes:
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
for o in list(bpy.data.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()
for o in meshes:
    if o.data.users > 1: o.data = o.data.copy()
    o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
mat = lambda o: o.data.materials[0].name if o.data.materials else ''
# 1) remove what is never seen: placeholder grid, engine internals, pedals
drop = {'WorldGridMaterial', 'MI_Mercedes_AMG_GT3_Evo_Engine_Components_Inst', 'MI_Carbon_Fiber_Tile_Tow_Normalmap_Engine_Components',
        'MI_Mercedes_AMG_GT3_Evo_Interior_Pedals', 'MI_Carbon_Fiber_Tile_Tow_Normalmap_Pedals'}
for o in list(meshes):
    if mat(o) in drop: meshes.remove(o); bpy.data.objects.remove(o, do_unlink=True)
# 2) decimate the dense interior and running gear (seen only through glass / behind the wheels)
dec = {'MI_Mercedes_AMG_GT3_Evo_Interior_Details': 0.3, 'MI_Mercedes_AMG_GT3_Evo_Interior_Chassis': 0.35, 'MI_Mercedes_AMG_GT3_Evo_Cockpit_Console': 0.35,
       'MI_Mercedes_AMG_GT3_Evo_Steering_Wheel_Inst': 0.3, 'MI_Mercedes_AMG_GT3_Evo_Suspension_Inst': 0.3, 'MI_Carbon_Fiber_Tile_Tow_Normalmap_Cockpit_Console': 0.4,
       'MI_Mercedes_AMG_GT3_Evo_Caliper_Inst': 0.45, 'MI_Carbon_Fiber_Tile_Tow_Normalmap_Interior_Chassis_Carbon': 0.5, 'MI_Carbon_Fiber_Tile_Tow_Normalmap_Seat': 0.45,
       'Net_Share': 0.5, 'MI_Mercedes_AMG_GT3_Evo_Rim_Inst': 0.35, 'MI_Mercedes_AMG_GT3_Evo_Exterior_Details': 0.45,
       'MI_Mercedes_AMG_GT3_Evo_Interior_Seat': 0.5, 'MI_Carbon_Fiber_Tile_Tow_Normalmap_Suspension': 0.4, 'Screws_Share': 0.4, 'MI_Mercedes_AMG_GT3_Evo_Tyre_Inst': 0.6}
dec['MI_Mercedes_AMG_GT3_Evo_Livery'] = 0.6
for o in meshes:
    r = dec.get(mat(o))
    if r and len(o.data.polygons) > 3000:
        m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = r
        bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='dec')
# 3) split the material-merged running gear into loose parts and sort them to the four corners
gear = {'MI_Mercedes_AMG_GT3_Evo_Rim_Inst', 'MI_Mercedes_AMG_GT3_Evo_Tyre_Inst', 'MI_Mercedes_AMG_GT3_Evo_Brake_Disc_Inst', 'MI_Mercedes_AMG_GT3_Evo_Caliper_Inst'}
parts = []
for o in list(meshes):
    if mat(o) not in gear: continue
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
    parts += [p for p in bpy.context.selected_objects]
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
cen = lambda o: np.array([tuple(v.co) for v in o.data.vertices]).mean(0)
# wheel centres from the tyres (largest loose tyre rings)
tyres = [p for p in parts if mat(p) == 'MI_Mercedes_AMG_GT3_Evo_Tyre_Inst']
WC = {}
for k, sx, sy in (('FL', 1, 1), ('FR', 1, -1), ('RL', -1, 1), ('RR', -1, -1)):
    cand = [p for p in tyres if np.sign(cen(p)[0]) == sx and np.sign(cen(p)[1]) == sy]
    P = np.array([tuple(v.co) for p in cand for v in p.data.vertices])
    WC[k] = ((P.min(0) + P.max(0)) / 2).round(4)
    print('WHEEL', k, WC[k], 'tyre parts', len(cand), 'dia', round(P.max(0)[2] - P.min(0)[2], 3))
def empty(name, loc=(0, 0, 0), parent=None, rot=None, world=False):
    e = bpy.data.objects.new(name, None); sc.collection.objects.link(e)
    if parent:
        e.parent = parent
        if world: bpy.context.view_layer.update(); loc = tuple(parent.matrix_world.inverted() @ Vector(loc))
    e.location = loc
    if rot is not None: e.rotation_euler = rot
    return e
def attach(o, parent):
    bpy.context.view_layer.update(); inv = parent.matrix_world.inverted(); o.data.transform(inv); o.parent = parent; o.matrix_world = parent.matrix_world.copy()
car = empty('Car'); body = empty('Body', (0.006, 0.0, 0.43), car)
used = set(); joined = {}
for k, c in WC.items():
    st = empty(f'Wheel_{k}_steer', tuple(c), car); sp = empty(f'Wheel_{k}_spin', (0, 0, 0), st)
    for p in parts:
        pc = cen(p)
        if abs(pc[0] - c[0]) < 0.42 and abs(pc[1] - c[1]) < 0.42 and pc[2] < 0.75:
            attach(p, st if mat(p) == 'MI_Mercedes_AMG_GT3_Evo_Caliper_Inst' else sp); used.add(p.name)
# join the many loose parts per wheel group to keep draw calls low
def join_children(parent):
    kids = [o for o in parent.children if o.type == 'MESH']
    bym = {}
    for o in kids: bym.setdefault(mat(o), []).append(o)
    for lst in bym.values():
        if len(lst) < 2: continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in lst: o.select_set(True)
        bpy.context.view_layer.objects.active = lst[0]; bpy.ops.object.join()
for k in WC: join_children(bpy.data.objects[f'Wheel_{k}_spin']); join_children(bpy.data.objects[f'Wheel_{k}_steer'])
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
# steering wheel: axis = smallest principal component
sw = [o for o in meshes if mat(o) in ('MI_Mercedes_AMG_GT3_Evo_Steering_Wheel_Inst', 'MI_Carbon_Fiber_Tile_Tow_Normalmap_Steering_Wheel')]
P = np.array([tuple(v.co) for o in sw for v in o.data.vertices]); c = P.mean(0)
u, s, vt = np.linalg.svd(P - c, full_matrices=False); ax = vt[2]
if ax[0] > 0: ax = -ax
z = Vector(ax).normalized(); x = Vector((0, 0, 1)).cross(z).normalized(); y = z.cross(x)
stw = empty('Steer', tuple(c), body, Matrix((x, y, z)).transposed().to_euler(), world=True)
for o in sw: attach(o, stw); used.add(o.name)
print('STEER axis', ax.round(3), 'centre', c.round(3))
# lamps: split the lamp meshes by what the texture shows under each face (red lens, LED dots, chrome reflector, black housing)
img = bpy.data.images['MI_Mercedes_AMG_GT3_Evo_Lights_baseColor.png']; IW, IH = img.size
PX = np.array(img.pixels[:]).reshape(IH, IW, 4)
lampsrc = bpy.data.materials['MI_Mercedes_AMG_GT3_Evo_Lights']
def lmat(name):
    m = bpy.data.materials.get(name)
    if not m: m = lampsrc.copy(); m.name = name
    return m
for o in [o for o in meshes if mat(o) == 'MI_Mercedes_AMG_GT3_Evo_Lights']:
    me = o.data; uv = me.uv_layers.active.data
    P = np.array([tuple(v.co) for v in me.vertices]); front = P[:, 0].mean() > 0; lower = front and P[:, 2].max() < 0.5
    names = []
    def idx(n):
        if n not in names: names.append(n)
        return names.index(n)
    fidx = []
    for p in me.polygons:
        u = np.mean([uv[i].uv[0] for i in p.loop_indices]); v = np.mean([uv[i].uv[1] for i in p.loop_indices])
        r, g, b, _ = PX[int((v % 1) * (IH - 1)), int((u % 1) * (IW - 1))]
        c = np.mean(P[list(p.vertices)], 0); side = 'L' if c[1] > 0 else 'R'
        if r > 0.12 and r > g * 2.2: k = 'GT3Tail'
        elif r > 0.5 and g > 0.5 and b < 0.35: k = 'GT3DRL_' + side if front else 'GT3Tail'
        elif r > 0.35 and g > 0.35:
            if front: k = 'GT3High' if lower else 'GT3Head'
            else: k = ('GT3RInd_' + side) if abs(c[1]) > 0.55 else 'GT3Rev'
        else: k = 'GT3LampHousing'
        fidx.append(idx(k))
    me.materials.clear()
    for n in names: me.materials.append(lmat(n))
    for p, k in zip(me.polygons, fidx): p.material_index = k
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in meshes:
    m = mat(o)
    if m.startswith('GT3'): o.name = m + ('_F' if np.array([tuple(v.co) for v in o.data.vertices])[:, 0].mean() > 0 else '_B')
    elif m == 'MI_Mercedes_AMG_GT3_Evo_Lights_Glass_Inst': o.name = 'LampGlass'
    elif m == 'MI_Mercedes_AMG_GT3_Evo_windows_Glass_Inst': o.name = 'WindowGlass'
print('LAMPS', sorted(o.name for o in meshes if mat(o).startswith('GT3')))
for o in meshes:
    if o.name not in used and o.parent is None: attach(o, body)
for img in list(bpy.data.images):
    if 'Screws_Share_metallicRoughness' in img.name and img.name.endswith('.001'):
        for m in bpy.data.materials:
            if m.node_tree:
                for n in m.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image == img: n.image = bpy.data.images.get('Screws_Share_metallicRoughness.png') or None
# 4) textures: livery 2048, everything else <= 1024
for img in bpy.data.images:
    if not img.size[0]: continue
    lim = 2048 if 'Livery_baseColor' in img.name else 1024
    if max(img.size) > lim:
        f = lim / max(img.size); img.scale(int(img.size[0] * f), int(img.size[1] * f))
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('TRIS', tris, 'MESHES', len([o for o in bpy.data.objects if o.type == 'MESH']))
bpy.ops.export_scene.gltf(filepath='/home/claude/gt3/out/car_gt3.glb', export_format='GLB', export_image_format='WEBP', export_image_quality=80,
                          export_apply=False, export_yup=True, export_extras=False, export_cameras=False, export_lights=False)
print('EXPORTED', os.path.getsize('/home/claude/gt3/out/car_gt3.glb') // 1024, 'KB')
