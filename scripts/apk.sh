#!/bin/bash
# Build a signed release APK. Needs: ANDROID_HOME, gradle, NETO_KS_PASS, and the keystore
# (NETO_KS_FILE, default android/neto-release.jks — never commit it).
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
"$ROOT/scripts/build.sh"
python3 - "$ROOT" <<'PY'
import sys,re
root=sys.argv[1]
s=open(f'{root}/dist/index.html',encoding='utf-8').read()
s=re.sub(r'<link rel="preconnect" href="https://fonts\.googleapis\.com">\n?','',s)
s=re.sub(r'<link href="https://fonts\.googleapis\.com/css2[^"]*" rel="stylesheet">','<link href="fonts.css" rel="stylesheet">',s)
s=s.replace('<head>\n','<head>\n<script>document.documentElement.classList.add("app-native")</script>\n',1)
assert 'googleapis' not in s
open(f'{root}/android/app/src/main/assets/www/index.html','w',encoding='utf-8').write(s)
PY
mkdir -p "$ROOT/android/app/src/main/assets/www/reels" && cp "$ROOT"/public/reels/* "$ROOT/android/app/src/main/assets/www/reels/"
cd "$ROOT/android" && gradle --no-daemon -q --max-workers=1 assembleRelease
echo "APK: $ROOT/android/app/build/outputs/apk/release/app-release.apk"
