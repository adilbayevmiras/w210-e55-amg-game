"""Drop texture references whose image failed to export (texture without a source), so gltf-transform and three.js load the file."""
import json, struct, sys
src, dst = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read()
L = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + L]); rest = b[20 + L:]
bad = {i for i, t in enumerate(j.get('textures', [])) if 'source' not in t and not t.get('extensions', {}).get('EXT_texture_webp')}
def walk(o):
    if isinstance(o, dict):
        for k in list(o):
            v = o[k]
            if isinstance(v, dict) and 'index' in v and k.endswith('Texture') and v['index'] in bad: del o[k]
            else: walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
walk(j.get('materials', []))
for i in bad: j['textures'][i] = {'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': 0}}}
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + len(rest)) + struct.pack('<II', len(js), 0x4E4F534A) + js + rest
open(dst, 'wb').write(out); print('fixed', sorted(bad))
