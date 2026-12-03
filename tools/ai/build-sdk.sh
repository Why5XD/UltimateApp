#!/bin/sh
# Rebuilds js/lib/anthropic-sdk.mjs: the official Anthropic TypeScript SDK (Apache-2.0) bundled into ONE browser ES module,
# because the app has no build step. Loaded only when an AI helper is used (js/ai.js → import('./lib/anthropic-sdk.mjs')).
# Usage: sh tools/ai/build-sdk.sh [version]   (needs node + npm; network for npm)
set -e
V=${1:-1.16.0}
D=$(mktemp -d)
cd "$D"
npm init -y >/dev/null
npm install --silent "@anthropic-ai/sdk@$V" esbuild@0.28.2
echo "export { default as Anthropic } from '@anthropic-ai/sdk';" > entry.mjs
cd - >/dev/null
"$D/node_modules/.bin/esbuild" "$D/entry.mjs" --bundle --format=esm --platform=browser --minify --legal-comments=eof --outfile=js/lib/anthropic-sdk.mjs
rm -rf "$D"
echo "built js/lib/anthropic-sdk.mjs from @anthropic-ai/sdk@$V"
