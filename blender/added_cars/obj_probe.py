import bpy, os, numpy as np
car = os.environ['CAR']
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f'/home/claude/cars/{car}/src/scene.gltf')
rows = []
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    vv = o.data.vertices; M = o.matrix_world
    P = np.array([tuple(M @ vv[i].co) for i in range(0, len(vv), max(1, len(vv)//300))])
    lo, hi = P.min(0), P.max(0); c = (lo+hi)/2
    t = sum(len(p.vertices)-2 for p in o.data.polygons)
    mat = ','.join(s.material.name[:22] for s in o.material_slots if s.material)
    rows.append((o.name[:34], mat[:46], t, c, hi-lo))
sc = float(os.environ.get('SC', '1'))
for r in sorted(rows, key=lambda r: (round(r[3][2]*sc, 1), r[0])):
    print(f"{r[0]:34s} {r[1]:46s} {r[2]:7d} c {np.round(r[3]*sc,2)} s {np.round(r[4]*sc,2)}")
