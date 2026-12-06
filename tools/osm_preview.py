import json, sys
from PIL import Image, ImageDraw
D='/home/claude/osmdata/'
ways=json.load(open(D+'map_context.json'))['elements']
X=lambda lon:(lon-71.43)*69900; Y=lambda lat:(lat-51.12)*111200
B=(-3600,4300,-4600,5200)  # x0,x1,y0,y1
S=0.25; W=int((B[1]-B[0])*S); H=int((B[3]-B[2])*S)
im=Image.new('RGB',(W,H),(30,34,30)); d=ImageDraw.Draw(im)
tf=lambda x,y:((x-B[0])*S,(B[3]-y)*S)
col={'primary':(255,255,255),'secondary':(200,200,200),'tertiary':(140,140,140),'pedestrian':(200,150,90)}
names=set()
for w in ways:
  t=w.get('tags',{}); pts=[tf(X(p['lon']),Y(p['lat'])) for p in w['geometry']]
  if 'waterway' in t: d.line(pts,fill=(60,120,200),width=6 if t.get('name','').startswith('Есіл') else 2); names.add(('W',t.get('name')))
  else: d.line(pts,fill=col.get(t.get('highway'),(90,90,90)),width={'primary':4,'secondary':3}.get(t.get('highway'),2))
LM={'arch':(51.104306,71.430083),'baiterek':(51.12828,71.43051),'khan':(51.13222,71.40389),'akorda':(51.12583,71.44639),'pyramid':(51.12302,71.46364),'eli':(51.12286,71.47050),'mosque':(51.12543,71.47217),'nur':(51.08921,71.41607)}
for k,(la,lo) in LM.items():
  x,y=tf(X(lo),Y(la)); d.ellipse([x-6,y-6,x+6,y+6],fill=(255,200,0)); d.text((x+8,y-6),k,fill=(255,220,80))
im.save('/home/claude/chk/osm_preview.png'); print(W,H)
print(sorted(n for n in names if n[1])[:20])
import collections
print(collections.Counter(w.get('tags',{}).get('lanes') for w in ways).most_common(8), collections.Counter(w.get('tags',{}).get('oneway') for w in ways).most_common(4), collections.Counter(w.get('tags',{}).get('junction') for w in ways).most_common(4), collections.Counter(w.get('tags',{}).get('bridge') for w in ways).most_common(4))
