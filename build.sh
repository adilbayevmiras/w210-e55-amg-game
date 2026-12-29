#!/bin/bash
set -e
cd /home/claude/game
npx esbuild src/main.js --bundle --minify --format=iife --target=es2020 --outfile=game.js --loader:.bin=binary --loader:.webp=dataurl --log-level=error
node --check game.js
echo BUILD_OK
