import sys,os,json,math,numpy as np,bpy,bmesh; sys.path.insert(0,'/home/claude/bays'); from mathutils import Vector
from cars import CARS
car=sys.argv[1]; mode=sys.argv[2]; k=CARS[car]()
G='/home/claude/reel2/geo2/'; M=json.load(open(G+car+'.json'))
def tri(m): return np.fromfile(f"{G}{car}_{m['k']}.f32",np.float32).reshape(-1,3,3)
if car=="lc300" and os.path.exists("native.py"):
    import native; native.add(k,M,tri)
C={'tub':(.30,.31,.32,.4),'blackp':(.022,.022,.024,.6),'blackg':(.014,.014,.015,.35),'cover':(.03,.03,.032,.5),'crinkle':(.02,.02,.022,.75),'alu':(.45,.46,.47,.42),'satin':(.6,.61,.63,.3),'steel':(.55,.56,.58,.3),'lead':(.3,.3,.32,.5),'foil':(.42,.42,.42,.5),'rubber':(.012,.012,.013,.8),'tape':(.05,.05,.05,.8),'rad':(.05,.05,.055,.6),'red':(.5,.02,.015,.4),'yellow':(.8,.5,.02,.4),'blue':(.02,.12,.55,.4),'mblue':(.02,.25,.7,.4),'orange':(.8,.22,.01,.5),'white':(.78,.77,.70,.4),'batt':(.03,.03,.032,.5),'felt':(.02,.02,.021,1),'carbon':(.02,.02,.022,.2),'pipe':(.35,.27,.20,.35),'braid':(.3,.3,.31,.5)}
METAL={'alu','satin','steel','lead','foil','pipe','braid'}
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; col=sc.collection; mats={}
for (p,m) in k.p:
    if m in mats: continue
    c=C.get(m,(.5,.5,.5,.5)); q=bpy.data.materials.new(m); q.use_nodes=True; b=q.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c[:3],1); b.inputs['Roughness'].default_value=c[3]; b.inputs['Metallic'].default_value=1 if m in METAL else 0; mats[m]=q
EYE=np.array((1.75,1.9,0)) if car!='huracan' else np.array((-1.4,1.9,0)); EYEH=np.array((1.6,.2,0)); objs=[]; tris=0
for (part,mat),L in k.p.items():
    V=[];F=[];U=[];b=0
    for v,f,uv,fix in L:
        bm=bmesh.new(); lay=bm.verts.layers.float_vector.new('uvv'); vs=[bm.verts.new((p[0],-p[2],p[1])) for p in v]
        if uv is not None:
            for q,w in zip(vs,uv): q[lay]=(w[0],w[1],0)
        for q in f:
            try: bm.faces.new([vs[i] for i in q])
            except ValueError: pass
        if uv is None and mat!='native': bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6)
        bmesh.ops.dissolve_degenerate(bm,edges=bm.edges,dist=1e-6)
        opn=sum(e.is_boundary for e in bm.edges)
        if not fix: bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        if opn>3:
            e=EYEH if part=='Hood' else EYE; e=Vector((e[0],-e[2],e[1])); s=sum((1 if (e-g.calc_center_median()).dot(g.normal)>0 else -1)*g.calc_area() for g in bm.faces)
            if s<0: bmesh.ops.reverse_faces(bm,faces=bm.faces)
        bm.verts.ensure_lookup_table()
        for i,q in enumerate(bm.verts): q.index=i
        V+=[tuple(q.co) for q in bm.verts]; U+=[tuple(q[lay])[:2] if uv is not None else None for q in bm.verts]; F+=[tuple(q.index+b for q in g.verts) for g in bm.faces]; b=len(V); bm.free()
    me=bpy.data.meshes.new(part+'__'+mat); me.from_pydata(V,[],F); me.materials.append(mats[mat]); ob=bpy.data.objects.new(me.name,me); col.objects.link(ob); objs.append(ob)
    for p in me.polygons: p.use_smooth=True
    me.set_sharp_from_angle(angle=math.radians(40)); uvl=me.uv_layers.new(name='UV')
    for p in me.polygons:
        n=p.normal; ax=max(range(3),key=lambda i:abs(n[i]))
        for li in p.loop_indices:
            i=me.loops[li].vertex_index; c=me.vertices[i].co; uvl.data[li].uv=U[i] if U[i] is not None else ((c.y,c.z) if ax==0 else (c.x,c.z) if ax==1 else (c.x,c.y))
    tris+=sum(len(p.vertices)-2 for p in me.polygons)
print('TRIS',tris,'objs',len(objs))
# anything standing higher than the closed bonnet?
bad={}
for o in objs:
    if o.name.startswith('Hood'): continue
    a=np.array([v.co for v in o.data.vertices]); a=np.c_[a[:,0],a[:,2],-a[:,1]]; s=(a[:,0]>k.H.x0+.02)&(a[:,0]<k.H.x1-.02)&(abs(a[:,2])<.9)
    if s.any(): d=a[s,1]-k.H.y(a[s,0],a[s,2]); i=d.argmax(); 
    if s.any() and d.max()>-.012: bad[o.name]=(round(float(d.max()),3),[round(float(q),2) for q in a[s][i]])
print('HIGH',bad)
# the car round it casts shade
S=[]
for m in M:
    if m['par'].startswith('Wheel') or not m['vis'] or (m.get('tr') and m.get('op',1)<.5) or m['par']=='Hood': continue
    S.append(tri(m))
S=np.concatenate(S); c=S.mean(1); H=k.H
ins=(c[:,0]>H.x0+.0)&(c[:,0]<H.x1-.02)&(abs(c[:,2])<np.interp(c[:,0],H.xs,H.zE)-.005)&(c[:,1]>.27) if car not in('gt3','w210') else np.zeros(len(c),bool)
if car=='gt3': pass
if car=='huracan': ins=(c[:,0]>-1.84)&(c[:,0]<-.8)&(abs(c[:,2])<.60)&(c[:,1]>.2)
ins|=(c[:,0]>H.x0)&(c[:,0]<H.x1)&(abs(c[:,2])<np.interp(c[:,0],H.xs,H.zE)+.004)&(c[:,1]>H.y(c[:,0],c[:,2])-.03)
S=S[~ins].reshape(-1,3); me=bpy.data.meshes.new('shell'); me.from_pydata([(p[0],-p[2],p[1]) for p in S],[],[(i,i+1,i+2) for i in range(0,len(S),3)]); sh=bpy.data.objects.new('shell',me); col.objects.link(sh); sm=bpy.data.materials.new('shell'); me.materials.append(sm)
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.75,.85,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=1.0
if mode=='preview':
    sc.cycles.samples=int(os.environ.get('SPP','20')); sc.cycles.use_denoising=True; sc.render.resolution_x=1000; sc.render.resolution_y=700; sc.view_settings.view_transform='AgX'; sc.view_settings.exposure=1.0
    l=bpy.data.lights.new('s','SUN'); l.energy=3; l.angle=.05; lo=bpy.data.objects.new('s',l); lo.rotation_euler=(.5,.5,.4); col.objects.link(lo)
    for o in objs:
        if o.name.startswith('Hood'): o.hide_render='hood' not in os.environ.get('VIEWS','')
    cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); col.objects.link(co); sc.camera=co; cam.clip_start=.02; xm=(H.x0+H.x1)/2; ym=float(H.y(xm,0)); q=-1 if car=='huracan' else 1
    V={'top':((xm+q*.75,ym+1.25,.01),(xm+q*.04,ym-.25,0),58),'l':((xm+q*.85,ym+.62,-.75),(xm,ym-.10,.05),58),'r':((xm+q*.85,ym+.62,.75),(xm,ym-.10,-.05),58),'hood':((xm+.6,ym-1.1,.01),(xm,ym,0),70)}
    for n in (os.environ.get('VIEWS') or 'top,l,r').split(','):
        p,t,f=V[n]; co.location=(p[0],-p[2],p[1]); d=Vector((t[0]-p[0],-(t[2]-p[2]),t[1]-p[1])); co.rotation_euler=d.to_track_quat('-Z','Y').to_euler(); cam.angle=math.radians(f); sc.render.filepath=f'/home/claude/bays/{car}_{n}.png'; bpy.ops.render.render(write_still=True)
else:
    sc.cycles.samples=int(os.environ.get('SPP','96')); sc.render.bake.target='VERTEX_COLORS'; w.light_settings.distance=.35
    for o in objs: a=o.data.color_attributes.new('AO','BYTE_COLOR','POINT'); o.data.color_attributes.active_color=a
    for o in bpy.context.view_layer.objects: o.select_set(False)
    def bake(L,hide):
        for o in objs: o.hide_render=o in hide
        for o in bpy.context.view_layer.objects: o.select_set(False)
        for o in L: o.select_set(True)
        if L: bpy.context.view_layer.objects.active=L[0]; bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
    H_=[o for o in objs if o.name.startswith('Hood')]; B_=[o for o in objs if o not in H_]
    bake(B_,H_)
    for o in objs:
        me=o.data; at=me.color_attributes['AO'].data; n=len(me.vertices)
        if o in H_ or '__dec_' in o.name:
            at.foreach_set('color',np.ones(n*4)); continue
        a=np.zeros(n*4); at.foreach_get('color',a); v=a.reshape(-1,4)[:,0]; e=np.zeros(len(me.edges)*2,int); me.edges.foreach_get('vertices',e); e=e.reshape(-1,2); d=np.bincount(e.ravel(),minlength=n)+1e-9
        for _ in range(2): sm=np.bincount(e[:,0],v[e[:,1]],n)+np.bincount(e[:,1],v[e[:,0]],n); v=np.where(d>.5,.5*v+.5*sm/d,v)
        v=np.clip(.10+.95*np.clip(v,0,1)**.8,0,1); a=np.repeat(v,4).reshape(-1,4); a[:,3]=1; at.foreach_set('color',a.ravel())
    bpy.data.objects.remove(sh); bpy.ops.export_scene.gltf(filepath=f'/home/claude/bays/{car}_raw.glb',export_format='GLB',export_materials='EXPORT',export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_yup=True); print('EXPORT ok')
