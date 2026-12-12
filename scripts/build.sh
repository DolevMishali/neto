#!/bin/bash
# Build dist/: src/index.html (Hebrew source) -> dist/index.html (HE+EN), plus public/ assets.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
python3 "$ROOT/i18n/build.py"
mkdir -p "$ROOT/dist" && cp -r "$ROOT/public/." "$ROOT/dist/"
echo "dist ready: $ROOT/dist/index.html"
