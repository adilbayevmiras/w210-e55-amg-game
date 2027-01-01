#!/bin/bash
set -e
cd /home/claude/game
VER=$(cat src/*.js src/*.bin index.html build.sh car-*.js bay-*.js cabin-*.js sounds.js *.glb | sed 's/game\.js?v=[0-9a-z]*/game.js/' | sha256sum | cut -c1-8)
DAY=$(date +%d.%m)
FILES=$(for f in car-*.js bay-*.js cabin-*.js sounds.js *.glb; do printf '"%s":"%s",' $f $(sha256sum $f | cut -c1-8); done)
npx esbuild src/main.js --bundle --minify --format=iife --target=es2020 --outfile=game.js --loader:.bin=binary --loader:.webp=dataurl --log-level=error "--define:__VER__=\"$VER\"" "--define:__DAY__=\"$DAY\"" "--define:__FILES__={${FILES%,}}"
node --check game.js
# the number makes browsers take the new file instead of the one they keep
sed -i "s/src=\"game\.js[^\"]*\"/src=\"game.js?v=$VER\"/" index.html
echo BUILD_OK $VER
