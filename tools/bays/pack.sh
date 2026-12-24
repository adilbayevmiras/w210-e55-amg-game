#!/bin/bash
# pack.sh car: bake shade, simplify, quantize, wrap into a script
set -e; cd /home/claude/bays; c=$1; python3 -W ignore make.py $c bake 2>&1 | grep -E "TRIS|HIGH|EXPORT|Error|line " || true
G=/home/claude/tools_gt/node_modules/.bin/gltf-transform; $G weld ${c}_raw.glb a_$c.glb >/dev/null; $G simplify a_$c.glb b_$c.glb --ratio 0.6 --error 0.0004 >/dev/null; $G quantize b_$c.glb bay_$c.glb --quantize-position 14 --quantize-normal 8 --quantize-color 8 --quantize-texcoord 12 >/dev/null
cp bay_$c.glb /home/claude/game/; node -e "const fs=require('fs');fs.writeFileSync('/home/claude/game/bay-$c.js','window.__BAY_${c^^}=\"'+fs.readFileSync('bay_$c.glb').toString('base64')+'\";')"; ls -la /home/claude/game/bay-$c.js | awk '{print $5,$9}'
