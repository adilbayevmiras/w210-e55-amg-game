#!/bin/bash
# export + optimise one car into the game folder
set -e
c=$1; cd /home/claude/cars
[ -n "$SKIP_EXPORT" ] || CAR=$c timeout 3000 python3 tools/gen_export.py > $c/export.log 2>CAR=$c timeout 3000 python3 tools/gen_export.py > $c/export.log 2>&11
GT=/home/claude/tools_gt/node_modules/.bin/gltf-transform; t=/tmp/gt_$c; rm -rf $t; mkdir -p $t
python3 tools/fix_glb.py $c/out/car.glb $t/f.glb
$GT dedup $t/f.glb $t/a.glb >/dev/null; $GT prune $t/a.glb $t/b.glb >/dev/null
$GT resize $t/b.glb $t/c.glb --width 1024 --height 1024 >/dev/null; $GT webp $t/c.glb $t/d.glb --quality 78 >/dev/null
$GT quantize $t/d.glb /home/claude/game/car_$c.glb --quantize-position 14 --quantize-normal 10 --quantize-texcoord 12 >/dev/null
U=$(echo $c | tr a-z A-Z)
python3 -c "import base64; b=open('/home/claude/game/car_$c.glb','rb').read(); open('/home/claude/game/car-$c.js','w').write('window.__CAR_$U=\"'+base64.b64encode(b).decode()+'\";')"
echo "$c done $(stat -c %s /home/claude/game/car_$c.glb)"
