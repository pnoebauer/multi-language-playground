#!/bin/bash
set -euo pipefail
export PLAYGROUND_TEST_ID="$(uuidgen)"
app="dist-mac/Multi-language Playground.app/Contents/MacOS/Playground"
"$app"
"$app"
"$app" --examples
