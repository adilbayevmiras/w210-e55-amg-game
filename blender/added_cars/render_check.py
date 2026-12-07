"""Render out/car.glb from several angles with lamp objects coloured by role, to check the rig."""
import bpy, os, math
from mathutils import Vector
CAR = os.environ['CAR']; ROOT = f'/home/claude/cars/{CAR}'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f'{ROOT}/out/car.glb')
sc = bpy.context.scene
COL = {'head': (1, 1, 1, 1), 'drl': (0.6, 0.9, 1, 1), 'high': (0.5, 0.5, 1, 1), 'tail': (0.7, 0, 0, 1), 'brake': (1, 0.2, 0.6, 1),
       'rev': (0.2, 1, 0.2, 1), 'ind': (1, 0.55, 0, 1), 'plate': (1, 1, 0.5, 1)}
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    n = o.name
    if n.startswith('LMP_'):
        role = n[4:].split('_')[0].split('.')[0]
        o.color = COL.get(role, (1, 0, 1, 1))
    elif any(p in n or (o.parent and p in o.parent.name) for p in ('Wheel_',)):
        o.color = (0.25, 0.25, 0.3, 1)
    else:
        o.color = (0.75, 0.75, 0.75, 1)
    p = o.parent
    while p:
        if p.name.startswith('Wheel_') and p.name.endswith('_spin'): o.color = (0.2, 0.5, 0.9, 1)
        if p.name.startswith('Wheel_') and p.name.endswith('_steer') and o.parent == p: o.color = (0.9, 0.2, 0.2, 1)
        if p.name.startswith('Steer'): o.color = (1, 1, 0, 1)
        p = p.parent
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading; sh.color_type = 'OBJECT'; sh.light = 'STUDIO'
sc.render.resolution_x, sc.render.resolution_y = 640, 400
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 40
shots = {'fl': (6.5, 4.5, 2.2), 'rr': (-6.5, -4.5, 2.2), 'front': (8, 0, 1.0), 'rear': (-8, 0, 1.2), 'side': (0, 9, 1), 'top': (0.01, 0, 11)}
os.makedirs(f'{ROOT}/chk', exist_ok=True)
for k, p in shots.items():
    cam.location = p
    d = Vector((0, 0, 0.6)) - Vector(p)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{ROOT}/chk/{k}.png'
    bpy.ops.render.render(write_still=True)
print('RENDERED')
