#!/bin/bash
set -e
cd /home/claude/gt3
python3 - <<'PY'
import json,struct
b=open('out/car_gt3.glb','rb').read(); L=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+L]); rest=b[20+L:]
bad=[i for i,t in enumerate(j.get('textures',[])) if 'source' not in t and not t.get('extensions')]
def scrub(o):
    if isinstance(o,dict):
        for k in list(o):
            v=o[k]
            if isinstance(v,dict) and 'index' in v and k.endswith('Texture') and v['index'] in bad: del o[k]
            else: scrub(v)
    elif isinstance(o,list):
        for v in o: scrub(v)
scrub(j['materials'])
js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*((4-len(js)%4)%4)
open('out/fix.glb','wb').write(b'glTF'+struct.pack('<II',2,20+len(js)+len(rest))+struct.pack('<I',len(js))+b'JSON'+js+rest)
PY
cd /home/claude/tools_gt
npx gltf-transform dedup ../gt3/out/fix.glb a.glb >/dev/null
npx gltf-transform prune a.glb b.glb --keep-attributes true >/dev/null
npx gltf-transform quantize b.glb ../gt3/out/car_gt3_q.glb --quantize-position 14 --quantize-normal 10 --quantize-texcoord 12 >/dev/null
cd /home/claude/gt3
python3 -c "import base64;open('/home/claude/game/car-gt3.js','w').write('window.__CAR_GT3=\"'+base64.b64encode(open('out/car_gt3_q.glb','rb').read()).decode()+'\";')"
ls -la out/car_gt3_q.glb /home/claude/game/car-gt3.js
