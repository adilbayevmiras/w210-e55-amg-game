# Under-bonnet parts. Car frame: x forward, y up, z right (metres).
import sys,json,numpy as np,math; sys.path.insert(0,'/home/claude/cabin')
from lib import *
R2='/home/claude/reel2/geo2/'
class Hood:
    def __init__(s,car):
        T=np.concatenate([np.array(l).reshape(-1,3,3) for l in json.load(open(f'{R2}hood_{car}.json')).values()]); s.T=T; P=T.reshape(-1,3)
        s.x0,s.x1=P[:,0].min(),P[:,0].max(); d=.01; s.d=d; s.zm=.95; nx=int((s.x1-s.x0)/d)+2; nz=int(2*s.zm/d)+1; G=np.full((nx,nz),9.); X=np.full((nx,nz),-9.)
        for t in T:
            a=np.c_[(t[:,0]-s.x0)/d,(t[:,2]+s.zm)/d]; D=(a[1,0]-a[0,0])*(a[2,1]-a[0,1])-(a[2,0]-a[0,0])*(a[1,1]-a[0,1])
            if abs(D)<1e-9: continue
            i0,i1=int(a[:,0].min()),min(nx-1,int(a[:,0].max())+1); j0,j1=max(0,int(a[:,1].min())),min(nz-1,int(a[:,1].max())+1); I,J=np.meshgrid(np.arange(i0,i1+1),np.arange(j0,j1+1),indexing='ij')
            u=((I-a[0,0])*(a[2,1]-a[0,1])-(a[2,0]-a[0,0])*(J-a[0,1]))/D; v=((a[1,0]-a[0,0])*(J-a[0,1])-(I-a[0,0])*(a[1,1]-a[0,1]))/D; ok=(u>-.02)&(v>-.02)&(u+v<1.02); y=t[0,1]+u*(t[1,1]-t[0,1])+v*(t[2,1]-t[0,1])
            G[I[ok],J[ok]]=np.minimum(G[I[ok],J[ok]],y[ok]); X[I[ok],J[ok]]=np.maximum(X[I[ok],J[ok]],y[ok])
        from scipy import ndimage as nd
        bad=G>8; ix=nd.distance_transform_edt(bad,return_distances=False,return_indices=True); s.G=np.where(bad,G[tuple(ix)],G); s.X=np.where(bad,X[tuple(ix)],X); s.ok=~bad
        s.zE=np.array([max([abs(j*d-s.zm) for j in np.where(s.ok[i])[0]] or [0]) for i in range(nx)]); s.zE=nd.minimum_filter1d(nd.gaussian_filter1d(s.zE,3),5)
        s.xs=s.x0+np.arange(nx)*d; s.rear=np.array([ (np.where(s.ok[:,j])[0].min() if s.ok[:,j].any() else 0) for j in range(nz)])*d+s.x0
    def E(s,x): return float(np.interp(x,s.xs,s.zE))
    def _g(s,A,x,z):
        i=np.clip((np.asarray(x,float)-s.x0)/s.d,0,A.shape[0]-1.001); j=np.clip((np.asarray(z,float)+s.zm)/s.d,0,A.shape[1]-1.001); a=i.astype(int);b=j.astype(int);u=i-a;v=j-b
        return A[a,b]*(1-u)*(1-v)+A[a+1,b]*u*(1-v)+A[a,b+1]*(1-u)*v+A[a+1,b+1]*u*v
    def y(s,x,z): return s._g(s.G,x,z)
class Bay(Kit):
    def __init__(k,car): super().__init__(); k.H=Hood(car); k.car=car; k.dec={}
    def h(k,x,z,g=.05): return float(k.H.y(x,z))-g
    # polygon plate with a rounded top edge; y may be a number or f(x,z)
    def slab(k,mat,poly,y,h,r=.012,rn=3,inset=0,rc=.02,cn=4):
        P=rounded(poly,rc,cn); f=y if callable(y) else (lambda x,z:y); n=len(P); A=sum(P[i][0]*P[(i+1)%n][1]-P[(i+1)%n][0]*P[i][1] for i in range(n)); P=P if A>0 else P[::-1]
        def off(d):
            Q=[]
            for i in range(n):
                a,b,c=P[i-1],P[i],P[(i+1)%n]; u=(b-a)/(np.linalg.norm(b-a)+1e-9); w=(c-b)/(np.linalg.norm(c-b)+1e-9); m=np.array([-(u[1]+w[1]),u[0]+w[0]]); l=np.linalg.norm(m); m=m/(l+1e-9); q=max(.5,m@np.array([-u[1],u[0]])); Q.append(b+m*d/q)
            return np.array(Q)
        rings=[(0,-h)]+[(0,-h*.5)]+[(r*(1-math.cos(t*math.pi/2/rn)),-r+r*math.sin(t*math.pi/2/rn)) for t in range(rn+1)]
        V=[];F=[]
        for d,dy in rings: Q=off(d) if d else P; V+=[(q[0],f(q[0],q[1])+dy,q[1]) for q in Q]
        for a in range(len(rings)-1):
            for i in range(n): j=(i+1)%n; F.append((a*n+i,a*n+j,(a+1)*n+j,(a+1)*n+i))
        b=(len(rings)-1)*n
        if not callable(y): F.append(tuple(b+i for i in range(n)))
        else:   # a lid that follows a curve: fill it with a fine net
            from matplotlib.path import Path; from scipy.spatial import Delaunay
            R=np.array([(v[0],v[2]) for v in V[b:]]); pa=Path(R); gx,gz=[np.arange(R[:,i].min(),R[:,i].max(),.045)+.02 for i in(0,1)]; I=np.array([(a_,c_) for a_ in gx for c_ in gz]).reshape(-1,2)
            I=I[pa.contains_points(I)] if len(I) else I; I=I[np.min(np.linalg.norm(I[:,None]-R[None],axis=2),axis=1)>.012] if len(I) else I; dy=rings[-1][1]
            Q=np.vstack([R,I]); V+=[(q[0],f(q[0],q[1])+dy,q[1]) for q in I]
            for t in Delaunay(Q).simplices:
                if pa.contains_point(Q[t].mean(0)):
                    u,w=Q[t[1]]-Q[t[0]],Q[t[2]]-Q[t[0]]; t=t if u[0]*w[1]-u[1]*w[0]>0 else t[::-1]; F.append(tuple(int(b+i) for i in t))
        k.add(mat,V,F)
    def box(k,mat,x,y,z,sx,sy,sz,r=.008,rot=None,seg=2): k.rbox(mat,(sx,sy,sz),(x,y,z),r,seg,rot)
    def hose(k,pts,r,mat='rubber',n=40,clamps=True,ribs=0,sides=14):
        P=smooth(pts,n if not ribs else ribs*4); R=[r]*len(P) if not ribs else [r*(1+.07*math.cos(i*math.pi/2*2)) for i in range(len(P))]; k.tube(mat,P,R,sides)
        if clamps:
            for a,b in((2,3),(-4,-3)):
                p,q=P[a],P[b]; d=(q-p)/np.linalg.norm(q-p); k.lathe('steel',[(r*1.0,-.006),(r*1.10,-.006),(r*1.10,.006),(r*1.0,.006)],p,d,20)
    def wire(k,pts,r=.004,mat='rubber'): k.tube(mat,smooth(pts,22),r,6)
    def bolt(k,x,y,z,r=.007,axis=(0,1,0),mat='steel'):
        a=np.array(axis,float); c=np.array((x,y,z)); k.cyl(mat,r*1.5,.002,c,axis,14,.0004); k.cyl(mat,r,.008,c+a*.004,axis,6,.001)
    def cap(k,x,y,z,r,mat,h=.02,axis=(0,1,0),ribs=14):
        a=np.array(axis,float);a/=np.linalg.norm(a); k.cyl(mat,r,h,np.array((x,y,z))+a*h/2,axis,28,.003); t=V(1,0,0) if abs(a[0])<.9 else V(0,0,1); u=np.cross(a,t);u/=np.linalg.norm(u);w=np.cross(u,a)
        for i in range(ribs):
            q=i/ribs*6.283; p=np.array((x,y,z))+a*h*.45+(u*math.cos(q)+w*math.sin(q))*r; k.rbox(mat,(.0035,h*.8,.0035),p,.001,1)
    # flat label: centre, half axes along x and z; id tells the game what to paint on it
    def label(k,id,c,u,v,mat=None):
        c,u,v=[np.array(q,float) for q in(c,u,v)]; P=[[c-u-v,c+u-v],[c-u+v,c+u+v]]; k.grid('dec_'+id,P,uv=[[(0,0),(1,0)],[(0,1),(1,1)]],fix=True)
    def text(k,id,x,z,w,h,y,face='front',slope=0): # readable from the front of the car: text runs towards -z... x axis is "up"
        k.label(id,(x,y,z),(0,0,-w/2),(-h/2 if face=='front' else h/2,0,0)) if face=='front' else k.label(id,(x,y,z),(0,0,w/2),(h/2,0,0))
    # ------ body
    def tub(k,xb,xf,yw,floor=.30,wi=.52,mat='tub',low='blackp',n=30,cowl=True,ledge=.10,lim=None):
        H=k.H; xs=np.linspace(xb,xf,n); sec=[]
        for x in xs:
            e=H.E(x)-.012; y=float(H.y(x,e-.03)); w=min(wi,e-.12); yl=min(yw,y-.09); s=[(e,y-.022),(e-.012,y-.045),(e-.035,y-.05),(e-.05,y-.04),(e-.05-ledge*.8,y-.045),(e-.07-ledge*.8,y-.06),(max(w+.05,e-.10-ledge),yl+.03),(w+.03,yl),(w,yl-.05),(w-.02,(yl+floor)/2),(w-.05,floor+.03),(w-.10,floor)]
            pts=[(x,yy,-zz) for zz,yy in s]+[(x,floor,0)]+[(x,yy,zz) for zz,yy in s[::-1]]; sec.append(pts)
        P=np.array(sec); m=P.shape[1]; lowf=lambda i,j: mat if min(j,1-j)*(m-1)<8.4 else low; k.grid(lowf,P,fix=True)
        # firewall and cowl
        e=H.E(xb)-.03; Z=np.linspace(-e,e,34); Q=[]
        for t in np.linspace(0,1,8): Q.append([(xb+.012*math.sin(t*9),floor+(float(H.y(xb+.03,z))-.05-floor)*t,z) for z in Z])
        k.grid('foil',Q,fix=True)
        if cowl:
            Z=np.linspace(-e,e,40); Q=[]
            for dx,dy in((-.05,-.012),(.02,-.018),(.075,-.024),(.10,-.034),(.105,-.075)):
                Q.append([(xb+dx+.05*(z/e)**2*-1*0,float(H.y(xb+max(dx,.02),z))+dy,z) for z in Z])
            k.grid('blackp',Q,fix=True); k.tube('rubber',[(xb+.085,float(H.y(xb+.085,z))-.014,z) for z in Z],.008,8)
            for z in np.linspace(-e+.08,e-.08,7): k.cyl('blackg',.009,.006,(xb+.055,float(H.y(xb+.055,z))-.018,z),n=12,b=.002)
    def tower(k,x,z,ytop,r=.10,mat='tub',bottom=.45):
        k.lathe(mat,[(r*1.28,bottom-ytop),(r*1.18,-.10),(r*1.08,-.03),(r*.98,-.006),(r*.86,0),(r*.52,0),(r*.48,-.008),(0,-.008)],(x,ytop,z),(0,1,0),40)
        k.cyl('rubber',r*.42,.018,(x,ytop+.003,z),n=28,b=.004); k.cyl('steel',.011,.03,(x,ytop+.015,z),n=6); 
        for a in range(3): q=a*2.094+.5; k.bolt(x+math.cos(q)*r*.72,ytop,z+math.sin(q)*r*.72,.0075)
    # radiator pack with the fan shroud seen from the engine side, top cover plate
    def rad(k,x,yb,yt,w,fans=2,cover=True,xf=None,cmat='blackp'):
        k.box('rad',x,(yb+yt)/2,0,.05,yt-yb,2*w,.004); 
        for s in(-1,1): k.box('blackp',x,(yb+yt)/2,s*(w+.02),.07,yt-yb+.02,.05,.01)
        k.box('blackp',x,yt+.012,0,.075,.03,2*w+.09,.01); k.box('blackg',x-.05,(yb+yt)/2,0,.05,yt-yb-.02,2*w-.02,.012)
        for i in range(fans):
            z=0 if fans==1 else (-1)**i*w*.49; r=min((yt-yb)/2-.02,w*.46 if fans>1 else 9); y=(yb+yt)/2; k.lathe('blackp',[(r*1.04,.0),(r*1.04,.035),(r*.98,.035),(r*.98,0)],(x-.075,y,z),(-1,0,0),40); k.cyl('blackg',r*.30,.05,(x-.10,y,z),(1,0,0),28); k.cyl('steel',r*.10,.055,(x-.102,y,z),(1,0,0),16)
            for b in range(7):
                a=b/7*6.283; k.push(T((x-.095,y,z),Rx(a))); k.grid('blackp',[[(.012*(.5-s)*(1+t)*1.6,r*(.28+.68*t),(s-.5)*(.05+.05*t)+.03*t*t) for s in(0,.5,1)] for t in np.linspace(0,1,6)],fix=True); k.pop()
            for b in range(4): a=b*1.571+.4; k.box('blackp',x-.112,y+math.cos(a)*r*.62,z+math.sin(a)*r*.62,.006,.010,r*.78,.002,Rx(1.571-a))
        if cover:
            xf=xf or x+.12; H=k.H; Q=[]; xs=np.linspace(x-.06,xf,7)
            for i,xx in enumerate(xs): e=min(H.E(xx)-.05,H.E(x)-.10); Q.append([(xx,float(H.y(xx,z))-(.045 if 0<i<6 else .07),z) for z in np.linspace(-e,e,30)])
            k.grid(cmat,Q,fix=True)
            for z in np.linspace(-w*.95,w*.95,7): k.cyl('blackg',.010,.006,(x+.02,float(H.y(x+.02,z))-.043,z),n=14,b=.002)
            y=float(H.y(x+.05,0)); k.box('steel',x+.05,y-.040,0,.07,.012,.09,.003); k.box('blackg',x+.05,y-.034,0,.03,.012,.05,.003); k.tube('yellow',[(x+.085,y-.036,.02),(x+.105,y-.030,.04),(x+.105,y-.030,.07),(x+.085,y-.036,.08)],.004,8)
    # ------ service items
    def battery(k,x,y,z,sx=.18,sz=.28,h=.17,cover=False,plus=1):
        k.box('blackp',x,y+h*.42,z,sx,h*.84,sz,.006); k.box('batt',x,y+h*.92,z,sx*1.0,h*.16,sz*1.0,.006); 
        for i in range(6): k.cyl('blackg',.011,.004,(x+sx*.12,y+h+.001,z+(i-2.5)*sz*.125),n=16)
        for s,m in((plus,'red'),(-plus,'blackg')):
            zz=z+s*sz*.38; xx=x-sx*.32; k.cyl('lead',.011,.02,(xx,y+h+.01,zz),n=16); k.box('steel',xx,y+h+.012,zz,.03,.012,.024,.003); 
            if m=='red': k.box('red',xx-.004,y+h+.022,zz+s*.004,.06,.026,.05,.008)
            k.wire([(xx,y+h+.016,zz),(xx-.05,y+h+.03,zz+s*.02),(xx-.10,y+h-.03,zz+s*.03),(xx-.14,y+h-.16,zz+s*.02)],.008,m if m=='red' else 'rubber')
        k.box('steel',x+sx*.0,y+h+.003,z,.024,.006,sz*1.06,.002); k.label('batt',(x+sx*.22,y+h+.0025,z),(0,0,-sz*.30),(-sx*.16,0,0))
    def bottle(k,x,y,z,sx,sy,sz,capm='blue',mat='white',fill=None,cr=.028,cx=0,cz=0,r=.035):
        k.box(mat,x,y+sy/2,z,sx,sy,sz,min(r,sx/2.2,sz/2.2),seg=4); k.box(mat,x,y+sy*.55,z,sx+.006,.010,sz+.006,.004); k.cyl(mat,cr*.9,.03,(x+cx,y+sy+.008,z+cz),n=24); k.cap(x+cx,y+sy+.018,z+cz,cr,capm,.020)
    def booster(k,x,y,z,r=.125):
        k.lathe('blackg',[(0,-.05),(r*.86,-.05),(r*.98,-.03),(r,0),(r*1.03,.004),(r*1.03,.012),(r,.016),(r*.9,.05),(r*.55,.075),(r*.3,.08),(0,.08)],(x,y,z),(1,0,0),44); k.cyl('alu',.030,.17,(x+.16,y,z),(1,0,0),24,.004); k.box('white',x+.15,y+.065,z,.16,.055,.075,.014,seg=3); k.cap(x+.17,y+.092,z,.026,'blackg',.018); k.label('brake',(x+.17,y+.1112,z),(0,0,-.019),(-.019,0,0))
        for a in range(4): q=a*1.571+.8; k.bolt(x-.052,y+math.cos(q)*r*.6,z+math.sin(q)*r*.6,.006,(1,0,0))
        for s in(-1,1): k.wire([(x+.13+s*.04,y+.01,z-s*.03),(x+.16+s*.04,y-.04,z-.09*s),(x+.05,y-.16,z-.10)],.0035,'steel')
        k.hose([(x+.05,y+.07,z+.02),(x+.09,y+.13,z+.06),(x+.10,y+.13,z+.14),(x+.08,y+.08,z+.22)],.011,clamps=False)
    def fusebox(k,x,y,z,sx,sz,h=.10,yaw=0):
        k.push(T((x,y,z),Ry(yaw))); k.box('blackp',0,h*.35,0,sx,h*.7,sz,.008); k.box('blackg',0,h*.85,0,sx+.012,h*.32,sz+.012,.012,seg=3)
        for s in(-1,1): k.box('blackp',0,h*.72,s*(sz/2+.008),.03,.045,.008,.003); 
        for i in range(4): k.box('blackg',(i-1.5)*sx*.2,h*1.015,0,.006,.006,sz*.8,.002)
        k.label('fuse',(sx*.0,h*1.012+.0065,0),(0,0,-sz*.30),(-sx*.16,0,0)); k.pop()
    def oilcap(k,x,y,z,r=.034,mat='blackg'): k.cyl('blackg',r*1.15,.01,(x,y,z),n=30); k.cap(x,y+.004,z,r,mat,.018); k.box(mat,x,y+.026,z,r*1.5,.010,.012,.004); k.label('oil',(x+r*.0,y+.0315,z),(0,0,-r*.72),(-r*.36,0,0)) if False else None
    def dip(k,x,y,z,mat='yellow'): k.cyl('steel',.005,.22,(x,y-.11,z),n=10); k.tube(mat,[(x+.0+math.cos(a)*.0,y+.018+math.sin(a)*.018,z+math.cos(a)*.018) for a in np.linspace(0,6.28,19)],.0045,8)
    def pulley(k,x,y,z,r,w=.03,mat='steel'): k.lathe(mat,[(0,-w/2),(r*.35,-w/2),(r*.4,-w*.3),(r*.85,-w*.3),(r*.9,-w/2),(r,-w/2),(r,-w*.35),(r*.96,-w*.25),(r*.96,w*.25),(r,w*.35),(r,w/2),(r*.9,w/2),(r*.85,w*.2),(r*.4,w*.2),(r*.3,w/2),(0,w/2)],(x,y,z),(1,0,0),36)
    def belt(k,x,C,w=.024): # C: circles (y,z,r) in order; outer hull loop
        pts=[(y+r*math.cos(a),z+r*math.sin(a)) for y,z,r in C for a in np.linspace(0,6.283,40)]; from scipy.spatial import ConvexHull; P=np.array(pts); P=P[ConvexHull(P).vertices]; P=np.vstack([P,P[:1]]); k.grid('rubber',[[(x-w/2,p[0],p[1]) for p in P],[(x+w/2,p[0],p[1]) for p in P]],fix=True)
    def ribbed(k,mat,x0,x1,z0,z1,y,n=5,axis='x',h=.006,w=.008):
        f=y if callable(y) else (lambda x,z:y)
        for i in range(n):
            t=(i+.5)/n
            if axis=='x': z=z0+(z1-z0)*t; a,b=f(x0,z),f(x1,z); k.box(mat,(x0+x1)/2,f((x0+x1)/2,z)+h*.2,z,math.hypot(x1-x0,b-a),h,w,.0025,Rz(math.atan2(b-a,x1-x0)))
            else: x=x0+(x1-x0)*t; k.box(mat,x,f(x,(z0+z1)/2)+h*.2,(z0+z1)/2,w,h,z1-z0,.0025)
    def surf(k,id,x,z,hx,hz,f,back=False):  # label lying on a curved surface
        s=np.linspace(-1,1,7); g=-1 if back else 1; k.grid('dec_'+id,[[(x-g*b*hx,f(x-g*b*hx,z-g*a*hz)+.0035,z-g*a*hz) for a in s] for b in s],uv=[[((a+1)/2,(b+1)/2) for a in s] for b in s],fix=True)
    def loom(k,pts,n=3,sp=.012,r=.006):
        P=np.array(pts,float)
        for i in range(n): k.tube('rubber',smooth(P+np.array([0,.4*sp*(i%2),(i-(n-1)/2)*sp]),30),r,7)
        S=smooth(P,8)
        for p,q in zip(S[1:-1],S[2:]): k.lathe('tape',[(sp*n*.62,-.008),(sp*n*.62,.008)],p,(q-p),12)
    # ------ under the bonnet lid: insulation felt inside a painted frame, latch
    def liner(k,inset=.13,x0=None,x1=None,frame=True,drop=.014,shape='std',mat='felt'):
        k.part='Hood'; H=k.H; a=(x0 or H.x0+.10); b=(x1 or H.x1-.16); nx,nz=44,60; P=[];U=np.linspace(0,1,nx);W=np.linspace(-1,1,nz)
        for u in U:
            x=a+(b-a)*u; row=[]; xx=x
            for w in W:
                e=H.E(x)-inset; z=w*e; rear=H.rear[min(len(H.rear)-1,int((z+H.zm)/H.d))]+.07; x2=max(x,rear+ (x-a)*.0) ; ed=min(1-abs(w),u*1.6,(1-u)*1.6); f=ss(0,.05,ed); y=float(H.y(x2,z))-drop*(.15+.85*f)
                g=ss(0,.02,abs(abs(w)-.42)-.0)*1; y+=.005*(1-ss(.0,.018,abs(abs(w)-.42)))*f+.005*(1-ss(0,.018,abs(u-.5)))*f*(abs(w)<.42)
                row.append((x2,y,z))
            P.append(row)
        k.grid(mat,P,flip=True,fix=True)
        for w in(-.8,-.3,.3,.8):
            for u in(.06,.94):
                x=a+(b-a)*u; z=w*(H.E(x)-inset); k.cyl('blackg',.012,.005,(x+.03*(u<.5)+ .06*(u<.5),float(H.y(x+.09*(u<.5),z))-drop-.002,z),n=14,b=.002)
        x=H.x1-.09; y=float(H.y(x,0)); k.tube('steel',[(x,y,-.03),(x,y-.045,-.03),(x,y-.055,0),(x,y-.045,.03),(x,y,.03)],.005,8); k.box('steel',x,y-.006,0,.05,.006,.10,.002); k.label('ac',(b-.02+.10,float(H.y(b+.08,.30))-.006,.30),(0,0,.05),(-.03,0,0)); k.part='Body'
def rounded(poly,r,n):
    P=[np.array(p,float) for p in poly]; O=[]; m=len(P)
    for i in range(m):
        a,b,c=P[i-1],P[i],P[(i+1)%m]; u=a-b; w=c-b; lu,lw=np.linalg.norm(u),np.linalg.norm(w); u/=lu; w/=lw; q=min(r,lu*.45,lw*.45)
        s,e=b+u*q,b+w*q
        for t in np.linspace(0,1,n+1): O.append(s*(1-t)**2+b*2*t*(1-t)+e*t*t)
    return np.array(O)
def sym(half): return half+[(x,-z) for x,z in half[::-1]]
