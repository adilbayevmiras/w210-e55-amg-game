# Mesh kit used by parts.py: every part is a list of (vertices, faces, uv, keep winding) per (part, material). Car frame: x forward, y up, z right.
import math,numpy as np
def V(*a): return np.array(a,float)
def Rx(a): c,s=math.cos(a),math.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]],float)
def Ry(a): c,s=math.cos(a),math.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]],float)
def Rz(a): c,s=math.cos(a),math.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1]],float)
def T(p,R=None): m=np.eye(4); m[:3,3]=p; m[:3,:3]=np.eye(3) if R is None else R; return m
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def smooth(pts,n):   # Catmull-Rom through the points, n samples even along the length
    P=np.array(pts,float); Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); O=[]
    for i in range(len(P)-1):
        a,b,c,d=Q[i:i+4]
        for t in np.linspace(0,1,24,endpoint=False): O.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    O=np.array(O+[P[-1]]); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(O,axis=0),axis=1))]; u=np.linspace(0,L[-1],n); return np.stack([np.interp(u,L,O[:,i]) for i in range(3)],1)
def frame(d):
    d=np.array(d,float); d/=np.linalg.norm(d)+1e-12; a=V(1,0,0) if abs(d[0])<.9 else V(0,0,1); u=np.cross(d,a); u/=np.linalg.norm(u); return d,u,np.cross(d,u)
class Kit:
    def __init__(k): k.p={}; k.part='Body'; k.M=[np.eye(4)]
    def push(k,m): k.M.append(k.M[-1]@m)
    def pop(k): k.M.pop()
    def add(k,mat,v,f,uv=None,fix=False):
        v=np.array(v,float); m=k.M[-1]; v=v@m[:3,:3].T+m[:3,3]; k.p.setdefault((k.part,mat),[]).append((v,[tuple(int(i) for i in q) for q in f],uv,fix))
    def grid(k,mat,P,uv=None,fix=False,flip=False):
        P=np.array(P,float); n,m=P.shape[:2]; v=P.reshape(-1,3); by={}
        for i in range(n-1):
            for j in range(m-1):
                q=(i*m+j,i*m+j+1,(i+1)*m+j+1,(i+1)*m+j); by.setdefault(mat(i,j) if callable(mat) else mat,[]).append(q[::-1] if flip else q)
        U=None if uv is None else [tuple(x) for r in uv for x in r]
        for a,f in by.items():
            if callable(mat): ix=sorted({i for q in f for i in q}); mp={i:t for t,i in enumerate(ix)}; k.add(a,v[ix],[[mp[i] for i in q] for q in f],None,False)
            else: k.add(a,v,f,U,False if uv is None else False)
    def lathe(k,mat,prof,c,axis=(0,1,0),n=24):
        d,u,w=frame(axis); c=np.array(c,float); v=[];f=[]; rows=[]
        for r,t in prof:
            if r<1e-6: rows.append([len(v)]); v.append(c+d*t); continue
            b=len(v); rows.append(list(range(b,b+n))); v+=[c+d*t+(u*math.cos(a)+w*math.sin(a))*r for a in np.arange(n)/n*2*math.pi]
        for A,B in zip(rows,rows[1:]):
            for i in range(n):
                j=(i+1)%n
                if len(A)==1 and len(B)==1: break
                f.append((A[0],B[j],B[i]) if len(A)==1 else (A[i],A[j],B[0]) if len(B)==1 else (A[i],A[j],B[j],B[i]))
        k.add(mat,v,f)
    def cyl(k,mat,r,h,c,axis=(0,1,0),n=20,b=0):
        a=h/2; k.lathe(mat,[(0,-a),(r,-a),(r,a),(0,a)] if not b else [(0,-a),(r-b,-a),(r,-a+b),(r,a-b),(r-b,a),(0,a)],c,axis,n)
    def tube(k,mat,pts,r,sides=12):
        P=np.array(pts,float); n=len(P); R=[r]*n if np.isscalar(r) else list(r); D=np.gradient(P,axis=0); D/=np.linalg.norm(D,axis=1)[:,None]+1e-12; _,u,_=frame(D[0]); v=[];f=[]; A=np.arange(sides)/sides*2*math.pi
        for i in range(n):
            u=u-D[i]*(u@D[i]); u/=np.linalg.norm(u)+1e-12; w=np.cross(D[i],u); v+=[P[i]+(u*math.cos(a)+w*math.sin(a))*R[i] for a in A]
        for i in range(n-1):
            for j in range(sides): q=(j+1)%sides; f.append((i*sides+j,i*sides+q,(i+1)*sides+q,(i+1)*sides+j))
        f.append(tuple(range(sides))[::-1]); f.append(tuple((n-1)*sides+j for j in range(sides))); k.add(mat,v,f)
    def rbox(k,mat,size,c,r=.005,seg=2,rot=None):   # box with rounded edges: a sphere pulled apart along the three axes
        h=np.array(size,float)/2; r=min(r,h.min()*.98); seg=max(1,seg); a=[-math.pi/2+(math.pi/2)*i/seg for i in range(seg+1)]; la=[(t,-1) for t in a]+[(-t,1) for t in a[::-1]]; lo=[]
        for qx,qz,s in((1,1,0),(-1,1,1),(-1,-1,2),(1,-1,3)): lo+=[((s+i/seg)*math.pi/2,qx,qz) for i in range(seg+1)]
        rows=[];v=[]
        for t,sy in la: rows.append(len(v)); v+=[((h[0]-r)*qx+r*math.cos(t)*math.cos(o),(h[1]-r)*sy+r*math.sin(t),(h[2]-r)*qz+r*math.cos(t)*math.sin(o)) for o,qx,qz in lo]
        m=len(lo); f=[]
        for i in range(len(la)-1):
            for j in range(m): q=(j+1)%m; f.append((rows[i]+j,rows[i+1]+j,rows[i+1]+q,rows[i]+q))
        f.append(tuple(range(m))); f.append(tuple(rows[-1]+j for j in range(m))[::-1]); v=np.array(v); v=v if rot is None else v@np.array(rot)[:3,:3].T; k.add(mat,v+np.array(c,float),f)
