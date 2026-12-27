#!/bin/bash
# Build the Android app around the web app. The page and its files are copied into the assets on every
# build; nothing under android/app/src/main/assets/www is kept in git.
#   scripts/apk.sh          signed release APK. Needs NETO_KS_PASS and the keystore (NETO_KS_FILE,
#                           default android/neto-release.jks; never commit it)
#   scripts/apk.sh debug    debug APK, no keystore needed (this is what CI builds)
# Both need ANDROID_HOME and JDK 17 or later; Gradle comes with the wrapper (android/gradlew).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
case "${1:-release}" in
  release) TASK=assembleRelease ;;
  debug) TASK=assembleDebug ;;
  *) echo "usage: $0 [release|debug]" >&2; exit 2 ;;
esac
"$ROOT/scripts/build.sh"
WWW="$ROOT/android/app/src/main/assets/www"
rm -rf "$WWW" && mkdir -p "$WWW" && cp -R "$ROOT/dist/." "$WWW/"
# the app-native class turns on the CSS and behaviour that only the Android app needs
node - "$WWW/index.html" <<'JS'
const fs = require('fs'), f = process.argv[2], s = fs.readFileSync(f, 'utf8');
const out = s.replace('<head>\n', '<head>\n<script>document.documentElement.classList.add("app-native")</script>\n');
if (out === s) throw new Error('apk.sh: no <head> line in dist/index.html');
fs.writeFileSync(f, out);
JS
cd "$ROOT/android" && ./gradlew --no-daemon -q --max-workers=1 "$TASK"
find "$ROOT/android/app/build/outputs/apk" -name '*.apk' -exec echo 'APK: {}' \;
