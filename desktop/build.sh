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
cp "$(command -v node)" "$resources/node"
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
if [[ ${1:-} == tauri ]]; then
    mkdir -p desktop/tauri/icons
    cp desktop/Resources/Icon.png desktop/tauri/icons/icon.png
    mv "$resources/Playground.icns" desktop/tauri/icons/icon.icns
    (cd desktop/tauri && ../../node_modules/.bin/tauri build --bundles app)
    name="Playground Tauri.app"
    bundle="desktop/tauri/target/release/bundle/macos/$name"
    ditto "$resources" "$bundle/Contents/Resources"
    trash "$app"
    app="$stage/$name"
    mv "$bundle" "$app"
else
    cp desktop/Resources/Info.plist "$app/Contents/"
    swiftc desktop/swift/src/*.swift -o "$app/Contents/MacOS/Playground"
fi
codesign --force --sign - "$app"
codesign --verify "$app"
if [[ -d "dist-mac/$name" ]]; then trash "dist-mac/$name"; fi
mv "$app" dist-mac/
rmdir "$stage"
