import bpy, numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/home/claude/gt3/src/scene.gltf')
img = bpy.data.images['MI_Mercedes_AMG_GT3_Evo_Lights_baseColor.png']; W, H = img.size
px = np.array(img.pixels[:]).reshape(H, W, 4)
for o in bpy.data.objects:
    if o.type != 'MESH' or not o.data.materials: continue
    mn = o.data.materials[0].name
    if mn not in ('MI_Mercedes_AMG_GT3_Evo_Lights', 'MI_Mercedes_AMG_GT3_Evo_Interactive_Lights', 'MI_Mercedes_AMG_GT3_Evo_Lights_Glass_Inst'): continue
    me = o.data; M = o.matrix_world
    P = np.array([tuple(M @ v.co) for v in me.vertices])
    print(o.name, mn, len(me.polygons), 'bbox', P.min(0).round(2), P.max(0).round(2))
    if mn != 'MI_Mercedes_AMG_GT3_Evo_Lights': continue
    uv = me.uv_layers.active.data
    cls = {}
    for p in me.polygons:
        u = np.mean([uv[i].uv[0] for i in p.loop_indices]); v = np.mean([uv[i].uv[1] for i in p.loop_indices])
        x = int((u % 1) * (W - 1)); y = int((v % 1) * (H - 1)); r, g, b, a = px[y, x]
        if r > 0.12 and r > g * 2.2: c = 'red'
        elif r > 0.5 and g > 0.5 and b < 0.35: c = 'led'
        elif r > 0.35 and g > 0.35: c = 'grey'
        else: c = 'black'
        cen = np.mean([P[i] for i in p.vertices], 0)
        cls.setdefault(c, []).append(cen)
    for c, a in cls.items():
        a = np.array(a); print('   ', c, len(a), 'x', a[:,0].min().round(2), a[:,0].max().round(2), 'y', a[:,1].min().round(2), a[:,1].max().round(2), 'z', a[:,2].min().round(2), a[:,2].max().round(2))
