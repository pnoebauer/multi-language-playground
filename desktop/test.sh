#!/bin/bash
set -euo pipefail
export PLAYGROUND_TEST_ID="$(uuidgen)"
stage=$(mktemp -d dist-mac/test.XXXXXX)
trap 'rm -rf "$stage"' EXIT
cp -cR "dist-mac/Multi-language Playground.app" "$stage/Tests.app"
app="$stage/Tests.app/Contents/MacOS/Playground"
swiftc -D TESTING desktop/swift/src/*.swift desktop/swift/tests/*.swift -o "$app"
codesign --force --sign - "$stage/Tests.app"
"$app"
"$app"
"$app" --examples
