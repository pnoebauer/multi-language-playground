#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist-mac
stage=$(mktemp -d dist-mac/build.XXXXXX)
name="Multi-language Playground.app"
app="$stage/$name"
resources="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$resources/shared" "$resources/desktop"
npm run build -- --base ./
uv python install 3.13 --install-dir dist-mac/runtime --no-bin
ditto dist-mac/runtime/cpython-3.13-macos-aarch64-none/ "$resources/.venv"
uv pip install --target "$resources/.venv/lib/python3.13/site-packages" --python "$resources/.venv/bin/python3" -r server/requirements.txt
cp desktop/server.js "$resources/desktop/"
cp package*.json "$resources/"
cp shared/sections.js "$resources/shared/"
rsync -a --exclude=__tests__ server "$resources/"
cp -R dist "$resources/"
npm ci --prefix "$resources" --omit=dev --ignore-scripts --no-audit --no-fund
icons="$stage/Playground.iconset"
mkdir "$icons"
for size in 16 32 128 256 512; do
    sips -z "$size" "$size" desktop/Resources/Icon.png --out "$icons/icon_${size}x${size}.png" >/dev/null
    sips -z "$((size*2))" "$((size*2))" desktop/Resources/Icon.png --out "$icons/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o "$resources/Playground.icns"
trash "$icons"
if [[ ${1:-} == electron ]]; then
    mkdir "$resources/desktop/electron"
    cp -R desktop/electron/src "$resources/desktop/electron/"
    npm pkg set --prefix "$resources" main=desktop/electron/src/main.js
    name="Playground Evaluation"
    node_modules/.bin/electron-packager "$resources" "$name" --out="$stage" \
      --electron-version="$(node -p "require('electron/package.json').version")" \
      --app-bundle-id=local.pnoebauer.playground.evaluation --app-version="$(plutil -extract CFBundleShortVersionString raw desktop/Resources/Info.plist)" \
      --icon="$resources/Playground.icns" --no-asar --no-prune --no-deref-symlinks
    app="$stage/$name-darwin-arm64/$name.app"
    codesign --force --deep --sign - "$app"
    codesign --verify --strict --deep "$app"
    if [[ -d "dist-mac/$name.app" ]]; then trash "dist-mac/$name.app"; fi
    mv "$app" dist-mac/
    trash "$stage"
    exit
fi
cp "$(command -v node)" "$resources/node"
cp desktop/Resources/Info.plist "$app/Contents/"
swiftc desktop/swift/src/*.swift -o "$app/Contents/MacOS/Playground"
codesign --force --sign - "$app"
codesign --verify "$app"
if [[ -d "dist-mac/$name" ]]; then trash "dist-mac/$name"; fi
mv "$app" dist-mac/
rmdir "$stage"
