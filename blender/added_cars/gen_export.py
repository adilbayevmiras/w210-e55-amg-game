"""Generic car rig/export for the game (Blender as a Python module).
Config: /home/claude/cars/<car>/cfg.json. Output: out/car.glb + out/meta.json.
Node layout matches the W210/GT3: Car > Body (pivot at CG) > [static meshes, Steer], Wheel_XX_steer > Wheel_XX_spin.
Front = +X, left = +Y, ground z = 0, origin at mid-wheelbase.
Lamps become separate objects named LMP_<role>[_L|_R] (head, high, drl, tail, brake, rev, ind_L, ind_R, plate).
Paint materials are renamed PAINT_*, window glass GLASSW_*, lamp lenses LENS_*."""
import bpy, os, re, json, math
import numpy as np
from mathutils import Vector, Matrix

CAR = os.environ['CAR']; ROOT = f'/home/claude/cars/{CAR}'
cfg = json.load(open(f'{ROOT}/cfg.json'))
os.makedirs(f'{ROOT}/out', exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f'{ROOT}/src/scene.gltf')
sc = bpy.context.scene

def meshes(): return [o for o in bpy.data.objects if o.type == 'MESH']
def mat(o): return o.data.materials[0].name if o.data.materials and o.data.materials[0] else ''
def rx(key): return re.compile(cfg[key], re.I) if cfg.get(key) else None
def matches(r, o): return r is not None and (r.search(o.name) or any(r.search(m.name) for m in o.data.materials if m))
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def V(o): return np.array([tuple(v.co) for v in o.data.vertices]) if len(o.data.vertices) else np.zeros((0, 3))
def select_only(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o

# ---- 1. flatten hierarchy, bake transforms, drop junk
for o in meshes():
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
for o in list(bpy.data.objects):
    if o.type != 'MESH': bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()
for o in meshes():
    if o.data.users > 1: o.data = o.data.copy()
    o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
drop = rx('drop')
for o in meshes():
    if matches(drop, o) or len(o.data.polygons) == 0: bpy.data.objects.remove(o, do_unlink=True)

# ---- 2. orientation (front -> +X) and scale
rot = cfg['rot_deg'] if 'rot_deg' in cfg else {'+x': 0, '-x': 180, '-y': 90, '+y': -90}[cfg['front']]
R = Matrix.Rotation(math.radians(rot), 4, 'Z') @ Matrix.Scale(cfg.get('scale', 1.0), 4)
for o in meshes(): o.data.transform(R)
tyre_r = rx('tyre')
tyres = [o for o in meshes() if matches(tyre_r, o)]
assert tyres, 'no tyres matched'
TP = np.vstack([V(o) for o in tyres])
C0 = (TP.min(0) + TP.max(0)) / 2   # models built away from the origin: centre on the tyres first
for o in meshes(): o.data.transform(Matrix.Translation((-C0[0], -C0[1], 0)))
TP = np.vstack([V(o) for o in tyres])
# split the tyre vertex cloud into four corners
xm = (TP[:, 0].min() + TP[:, 0].max()) / 2
WC = {}; WR = {}
for k, sx, sy in (('FL', 1, 1), ('FR', 1, -1), ('RL', -1, 1), ('RR', -1, -1)):
    P = TP[(np.sign(TP[:, 0] - xm) == sx) & (np.sign(TP[:, 1]) == sy)]
    lo, hi = P.min(0), P.max(0); WC[k] = (lo + hi) / 2; WR[k] = (hi[2] - lo[2]) / 2
    WC[k][1] = (lo[1] + hi[1]) / 2
ground = min(WC[k][2] - WR[k] for k in WC)
mid = Vector(((WC['FL'][0] + WC['RL'][0]) / 2, 0, ground))
T = Matrix.Translation(-mid)
for o in meshes(): o.data.transform(T)
for k in WC: WC[k] = WC[k] - np.array(mid)
wb = WC['FL'][0] - WC['RL'][0]
print('WHEELS', {k: WC[k].round(3).tolist() for k in WC}, 'R', {k: round(WR[k], 3) for k in WR}, 'wb', round(wb, 3))
AP = np.vstack([V(o) for o in meshes()])
lo, hi = AP.min(0), AP.max(0)
print('DIMS', (hi - lo).round(3), 'tris', sum(tris(o) for o in meshes()))

# ---- 3. crop stray faces outside the body box (flares/billboards some game rips carry)
crop = cfg.get('crop')
if crop:
    for o in meshes():
        Pv = V(o)
        if not len(Pv): continue
        bad = [p.index for p in o.data.polygons if not (crop[0] <= Pv[list(p.vertices)][:, 0].mean() <= crop[1])]
        if bad:
            select_only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
            for i in bad: o.data.polygons[i].select = True
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.delete(type='FACE'); bpy.ops.object.mode_set(mode='OBJECT')

# ---- 4. split objects whose faces must go to different places (by side / by front-rear) using per-face material slots
def island_centres(o):
    """bbox centre of the loose part each face belongs to"""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); cen = [None] * len(bm.faces); seen = set()
    for f in bm.faces:
        if f.index in seen: continue
        stack, isl = [f], []
        seen.add(f.index)
        while stack:
            g = stack.pop(); isl.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen: seen.add(h.index); stack.append(h)
        P = np.array([tuple(v.co) for g in isl for v in g.verts]); c = (P.min(0) + P.max(0)) / 2
        for g in isl: cen[g.index] = c
    bm.free(); return cen
def split_faces(o, keyfn, keep_name=True, by_island=False):
    """keyfn(face_centroid, face_normal) -> key string; faces with the same key end up in one object named <base>__<key>."""
    Pv = V(o); keys = []; ic = island_centres(o) if by_island else None
    for p in o.data.polygons:
        c = ic[p.index] if by_island else Pv[list(p.vertices)].mean(0); keys.append(keyfn(c, np.array(tuple(p.normal))))
    uk = sorted(set(keys))
    if len(uk) == 1:
        o['key'] = uk[0]; return [o]
    base = o.name; src_mats = list(o.data.materials)
    # tag faces with a temporary material per key, separate, then restore the original material on each piece
    tmp = []
    for k in uk:
        m = bpy.data.materials.new(f'__k__{k}'); tmp.append(m)
    nmat = len(src_mats)
    orig_idx = [p.material_index for p in o.data.polygons]
    for m in tmp: o.data.materials.append(m)
    for p, k in zip(o.data.polygons, keys): p.material_index = nmat + uk.index(k)
    select_only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
    parts = [x for x in bpy.context.selected_objects]
    out = []
    for x in parts:
        used = {p.material_index for p in x.data.polygons}
        km = [x.data.materials[i].name for i in used if x.data.materials[i] and x.data.materials[i].name.startswith('__k__')]
        if not km: continue
        k = km[0][5:]; x['key'] = k; x.name = f'{base}__{k}'
        # restore: every face back to the first original material (lamp/paint pieces use a single material in practice)
        first = src_mats[0] if src_mats else None
        x.data.materials.clear()
        if first: x.data.materials.append(first)
        for p in x.data.polygons: p.material_index = 0
        out.append(x)
    for m in tmp: bpy.data.materials.remove(m)
    return out

# game rips merge many parts per material: split such objects into loose parts and pick out wheel parts / boxed parts
def loose_pick(objs, pick):
    for o in list(objs):
        select_only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
        parts = list(bpy.context.selected_objects); keep = []
        for x in parts:
            tag = pick(V(x))
            if tag: x[tag] = 1; x.name = f'{o.name}__{tag}'
            else: keep.append(x)
        if len(keep) > 1:
            bpy.ops.object.select_all(action='DESELECT')
            for x in keep: x.select_set(True)
            bpy.context.view_layer.objects.active = keep[0]; bpy.ops.object.join()
boxes = cfg.get('loose_boxes', [])
def in_box(P, b): lo2, hi2 = P.min(0), P.max(0); return lo2[0] >= b[0] and hi2[0] <= b[1] and lo2[1] >= b[2] and hi2[1] <= b[3] and lo2[2] >= b[4] and hi2[2] <= b[5]
if cfg.get('wheel_auto') or boxes:
    def touches(o):
        P = V(o)
        if not len(P): return False
        lo2, hi2 = P.min(0), P.max(0)
        if cfg.get('wheel_auto') and lo2[2] < max(WR.values()) * 2.1 and not matches(tyre_r, o): return True
        return any(lo2[0] <= b[1] and hi2[0] >= b[0] and lo2[1] <= b[3] and hi2[1] >= b[2] and lo2[2] <= b[5] and hi2[2] >= b[4] for b in [x['box'] for x in boxes])
    def pick(P):
        for b in boxes:
            if in_box(P, b['box']): return b['tag']
        if cfg.get('wheel_auto') and in_wheel_early(P): return 'wp'
        return None
    def in_wheel_early(P):
        lo2, hi2 = P.min(0), P.max(0); c = (lo2 + hi2) / 2
        for k in WC:
            w = WC[k]; r = WR[k]
            if np.sign(c[1]) != np.sign(w[1]) or not (abs(w[1]) - 0.4 < abs(c[1]) < abs(w[1]) + 0.2): continue
            if np.hypot(P[:, 0] - w[0], P[:, 2] - w[2]).max() < r * 1.0: return True   # every vertex inside the wheel disc: spokes, caps, bolts
        return False
    loose_pick([o for o in meshes() if touches(o)], pick)
# wheel parts: anything that sits inside a wheel cylinder; merged per-axle objects are split by side first
wheel_extra = rx('wheel_parts')
cal_r = rx('caliper')
for o in meshes():   # tag before any renaming split; custom props survive mesh.separate
    if matches(tyre_r, o) or matches(wheel_extra, o): o['wp'] = 1
    if matches(cal_r, o): o['cal'] = 1
def in_wheel(P):
    lo, hi = P.min(0), P.max(0); c = (lo + hi) / 2
    for k in WC:
        w = WC[k]; r = WR[k]
        if abs(c[0] - w[0]) < r * 1.05 and abs(c[2] - w[2]) < r * 1.05 and (hi[0] - lo[0]) < 2.2 * r and (hi[2] - lo[2]) < 2.2 * r \
           and np.sign(c[1]) == np.sign(w[1]) and abs(c[1]) > abs(w[1]) - 0.42 and abs(c[1]) < abs(w[1]) + 0.2:
            return k
    return None
for o in list(meshes()):
    if not o.get('wp'): continue
    Pv = V(o)
    if not len(Pv): continue
    if Pv[:, 1].min() < -0.3 and Pv[:, 1].max() > 0.3:   # spans both sides: split L/R
        split_faces(o, lambda c, n: 'L' if c[1] > 0 else 'R')
for o in list(meshes()):
    if not o.get('wp'): continue
    Pv = V(o)
    if len(Pv) and (Pv[:, 0].max() - Pv[:, 0].min()) > wb * 0.6:   # spans both axles: split F/R
        split_faces(o, lambda c, n: 'F' if c[0] > 0 else 'B')

# ---- 5. lamps: rules -> roles, optional outer split for indicators
L_rules = cfg.get('lamps', [])
halfw = max(abs(lo[1]), abs(hi[1]))
lampobjs = []
for rule in L_rules:
    r = re.compile(rule['match'], re.I)
    for o in list(meshes()):
        if o.get('lamp') or not r.search(o.name + '|' + mat(o)): continue
        zone = rule.get('zone')   # 'front' / 'rear' / None
        def key(c, n, rule=rule):
            fr = 'f' if c[0] > 0 else 'r'
            if rule.get('zone') == 'front' and fr != 'f': return 'skip'
            if rule.get('zone') == 'rear' and fr != 'r': return 'skip'
            role = rule.get('front' if fr == 'f' else 'rear', rule.get('role'))
            if role is None: return 'skip'
            side = 'L' if c[1] > 0 else 'R'
            fb = rule.get('face_box')   # only faces inside this box [x0, x1, |y|0, |y|1, z0, z1] become the lamp
            if fb and not (fb[0] <= c[0] <= fb[1] and fb[2] <= abs(c[1]) <= fb[3] and fb[4] <= c[2] <= fb[5]): return 'skip'
            for im in rule.get('island_map', []):   # [role, x0, x1, |y|0, |y|1, z0, z1] on the loose part's centre
                if im[1] <= c[0] <= im[2] and im[3] <= abs(c[1]) <= im[4] and im[5] <= c[2] <= im[6]: return f'{im[0]}_{side}' if im[0] in ('ind', 'mir') else im[0]
            if rule.get('outer_y') and abs(c[1]) > rule['outer_y'] and (rule.get('outer_zone') in (None, fr)):
                ir = rule.get('outer_role', 'ind')
                return f'{ir}_{side}' if ir in ('ind', 'mir') else ir
            if rule.get('inner_y') and abs(c[1]) < rule['inner_y'] and (rule.get('inner_zone') in (None, fr)):
                return rule.get('inner_role', 'rev')
            for bd in rule.get('bands', []):   # [role, z0, z1] on the face centre
                if bd[1] <= c[2] < bd[2]: return f'{bd[0]}_{side}' if bd[0] in ('ind', 'mir') else bd[0]
            if rule.get('zmax') is not None and c[2] > rule['zmax'] and (rule.get('above_zone') in (None, fr)):
                ab = rule.get('above', 'skip'); return f'{ab}_{side}' if ab in ('ind', 'mir') else ab
            if role in ('ind', 'mir'): return f'{role}_{side}'
            return role
        parts = split_faces(o, key, by_island=bool(rule.get('island_map')))
        print('SPLIT', o.name if o.name in bpy.data.objects else '?', rule['match'], [(p.name, p.get('key'), len(p.data.polygons)) for p in parts])
        for p in parts:
            k = p.get('key', '')
            if k == 'skip': p['lamp'] = 'none'; continue
            p['lamp'] = k; p.name = f'LMP_{k}'; lampobjs.append(p)
if os.environ.get('STOP') == 'lamps': raise SystemExit
print('LAMPS', sorted(set(o.name.split('.')[0] for o in meshes() if o.name.startswith('LMP_'))))

# ---- 6. decimate to the triangle budget (lamps, glass and small parts untouched)
budget = cfg.get('budget', 160000)
total = sum(tris(o) for o in meshes())
if total > budget:
    pl = cfg.get('planar')
    if pl:   # dissolve coplanar faces first: removes CAD tessellation without changing the shape
        for o in [o for o in meshes() if tris(o) > 4000 and not o.name.startswith('LMP_')]:
            m = o.modifiers.new('pl', 'DECIMATE'); m.decimate_type = 'DISSOLVE'; m.angle_limit = math.radians(pl); m.delimit = {'UV', 'MATERIAL', 'SHARP'}
            select_only(o); bpy.ops.object.modifier_apply(modifier='pl'); o['pl'] = 1
            m = o.modifiers.new('tr', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='tr')
        total = sum(tris(o) for o in meshes()); print('PLANAR ->', total)
    big = [o for o in meshes() if tris(o) > 1500 and not o.name.startswith('LMP_')]
    bt = sum(tris(o) for o in big); keep = total - bt
    boost = lambda o: next((v for k, v in cfg.get('dec_boost', {}).items() if re.search(k, mat(o))), 1.0)
    lo_r, hi_r = 0.005, 1.0
    for _ in range(40):   # bisect a base ratio so the boosted ratios hit the budget
        ratio = (lo_r + hi_r) / 2
        got = keep + sum(tris(o) * min(1, ratio * boost(o)) for o in big)
        lo_r, hi_r = (ratio, hi_r) if got < budget else (lo_r, ratio)
    for o in big:
        r = ratio * boost(o)
        if r >= 0.98: continue
        m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = min(1, r); m.use_collapse_triangulate = True
        select_only(o); bpy.ops.object.modifier_apply(modifier='dec'); o['dec'] = 1
    # decimated meshes lose their authored normals: rebuild smooth shading with hard edges only at real creases
    for o in meshes():
        if not o.get('dec') and not o.get('pl'): continue
        select_only(o)
        try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
        except Exception: pass
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(cfg.get('smooth_deg', 40)), keep_sharp_edges=False)
    print('DECIMATE ratio', round(ratio, 3), '->', sum(tris(o) for o in meshes()))

# panels whose authored normals are bent by the folded edges: weighted by face area instead, hard edges stay
rw = cfg.get('reweight')
if rw:
    for o in meshes():
        if not re.search(rw, o.name): continue
        select_only(o)
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.00005); bpy.ops.object.mode_set(mode='OBJECT')
        try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
        except Exception: pass
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(cfg.get('reweight_deg', 32)), keep_sharp_edges=False)
        m = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); m.mode = 'FACE_AREA'; m.weight = 100; m.keep_sharp = True; bpy.ops.object.modifier_apply(modifier='wn')

# ---- 7. material tags
paint_r, glass_r, lens_r = rx('paint'), rx('glass'), rx('lens')
for m in bpy.data.materials:
    n = m.name
    if n.startswith(('PAINT_', 'GLASSW_', 'LENS_')): continue
    if paint_r and paint_r.search(n): m.name = 'PAINT_' + n
    elif glass_r and glass_r.search(n): m.name = 'GLASSW_' + n
    elif lens_r and lens_r.search(n): m.name = 'LENS_' + n

# ---- 8. rig: Car, Body, wheels, steering wheel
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
spec_a = cfg['cg_a']   # CG distance behind the front axle (m)
cg_x = WC['FL'][0] - spec_a
car = empty('Car'); body = empty('Body', (cg_x, 0.0, cfg.get('cg_h', 0.55)), car)
used = set()
for k in WC:
    st = empty(f'Wheel_{k}_steer', tuple(WC[k]), car); sp = empty(f'Wheel_{k}_spin', (0, 0, 0), st)
    for o in meshes():
        if o.name in used or o.name.startswith('LMP_'): continue
        if not o.get('wp'): continue
        Pv = V(o)
        if not len(Pv) or in_wheel(Pv) != k: continue
        lo2, hi2 = Pv.min(0), Pv.max(0); c = (lo2 + hi2) / 2
        offaxis = math.hypot(c[0] - WC[k][0], c[2] - WC[k][2]) > 0.05   # off the axle (callipers) stays with the hub; caps and badges spin
        attach(o, st if (o.get('cal') or (offaxis and cfg.get('offaxis_hub'))) else sp); used.add(o.name)   # bolts and spokes off the axle spin too; only callipers stay
# one mesh per wheel node: loose-part rips leave hundreds of tiny pieces (one draw call each)
for k in WC:
    for nm in (f'Wheel_{k}_spin', f'Wheel_{k}_steer'):
        kids = [o for o in meshes() if o.parent and o.parent.name == nm]
        if len(kids) > 1:
            bpy.ops.object.select_all(action='DESELECT')
            for o in kids: o.select_set(True)
            bpy.context.view_layer.objects.active = kids[0]; bpy.ops.object.join()
steer_meta = None
steer_r = rx('steer')
sx = rx('steer_exclude')
sw = [o for o in meshes() if (matches(steer_r, o) or o.get('steer')) and o.name not in used and not matches(sx, o)]
if sw:
    P = np.vstack([V(o) for o in sw]); c = P.mean(0)
    u, s, vt = np.linalg.svd(P - c, full_matrices=False); ax = vt[2]
    if ax[0] > 0: ax = -ax                       # column points back toward the driver
    z = Vector(ax).normalized(); x = Vector((0, 0, 1)).cross(z).normalized(); y = z.cross(x)
    stw = empty('Steer', tuple(c), body, Matrix((x, y, z)).transposed().to_euler(), world=True)
    for o in sw: attach(o, stw); used.add(o.name)
    steer_meta = {'c': c.round(3).tolist(), 'axis': ax.round(3).tolist()}
    print('STEER', steer_meta)
for o in meshes():
    if o.name not in used and o.parent is None: attach(o, body)

# ---- 9. lamp centres for light beams, textures, export
heads = [o for o in meshes() if o.name.startswith(('LMP_head', 'LMP_drl', 'LMP_high'))]
lampc = {}
for side, sgn in (('L', 1), ('R', -1)):
    pts = []
    for o in heads:
        bpy.context.view_layer.update(); Mw = o.matrix_world
        for v in o.data.vertices[:]:
            w = Mw @ v.co
            if np.sign(w.y) == sgn: pts.append(tuple(w))
    if pts:
        P = np.array(pts); lampc[side] = [round(float(P[:, 0].max()), 3), round(float(P[:, 1].mean()), 3), round(float(P[:, 2].mean()), 3)]
for img in bpy.data.images:
    if not img.size[0]: continue
    lim = cfg.get('tex', 1024)
    if max(img.size) > lim:
        f = lim / max(img.size); img.scale(max(1, int(img.size[0] * f)), max(1, int(img.size[1] * f)))
AP = np.vstack([np.array([tuple(o.matrix_world @ v.co) for v in o.data.vertices[::1]]) for o in meshes() if len(o.data.vertices) and o.name.startswith('LMP_') is False][:1])
meta = {'wheels': {k: [round(float(x), 4) for x in WC[k]] for k in WC}, 'R': {k: round(float(WR[k]), 4) for k in WR}, 'wb': round(float(wb), 4),
        'dims': (hi - lo).round(3).tolist(), 'steer': steer_meta, 'lampc': lampc, 'cg_x': round(float(cg_x), 4),
        'tris': sum(tris(o) for o in meshes())}
json.dump(meta, open(f'{ROOT}/out/meta.json', 'w'), indent=1)
print('META', json.dumps(meta))
bpy.ops.export_scene.gltf(filepath=f'{ROOT}/out/car.glb', export_format='GLB', export_image_format='WEBP', export_image_quality=80,
                          export_apply=False, export_yup=True, export_extras=False, export_cameras=False, export_lights=False)
print('EXPORTED', os.path.getsize(f'{ROOT}/out/car.glb') // 1024, 'KB')
