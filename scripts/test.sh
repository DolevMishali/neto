#!/bin/bash
# Build, then run every lesson end-to-end in Hebrew and English (Playwright).
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
"$ROOT/scripts/build.sh"
python3 "$ROOT/tests/e2e.py" he
python3 "$ROOT/tests/e2e.py" en
