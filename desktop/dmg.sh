#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../dist-mac"
app="Multi-language Playground.app"
version=$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")
image="Playground-$version-arm64.dmg"
codesign --verify --strict --deep "$app"
stage=$(mktemp -d ./dmg.XXXXXX)
trap 'trash "$stage"' EXIT
ditto "$app" "$stage/$app"
ln -s /Applications "$stage/Applications"
cat > "$stage/Installation.txt" <<'TEXT'
Multi-language Playground for Apple Silicon

Drag Multi-language Playground to Applications. Eject this disk and open
the app from Applications.

This private build is locally signed and has not been notarized by Apple.
If macOS blocks it, only approve a build you trust. After trying to open
the app, look for its name in System Settings > Privacy & Security.
Choose Open Anyway if offered and confirm the prompt.

Only open trusted files. The playground executes code automatically.
TEXT
hdiutil create -quiet -fs HFS+ -format UDZO -srcfolder "$stage" -volname "Playground $version" "$image"
hdiutil verify -quiet "$image"
shasum -a 256 "$image"
