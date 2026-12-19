$ErrorActionPreference = 'Stop'
$shim='./scripts/mobile/memory.js'
npx.cmd --yes esbuild@0.28.2 scripts/mobile/online.js --bundle --format=iife --global-name=StudioOnline --minify --target=es2020 --outfile=studio-online.js --inject:$shim --alias:fs=$shim --alias:node:fs=$shim --alias:path=$shim --alias:node:path=$shim --alias:url=$shim --alias:node:url=$shim --alias:crypto=$shim
