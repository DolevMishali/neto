"""Dump every Hebrew string the build translates to i18n/he_all.json (a debugging aid, not in git)."""
import json
import os

from build import HERE, ROOT, Strings, build_files
from srcload import load

strings = Strings({})
build_files(load(ROOT), strings)
with open(os.path.join(HERE, 'he_all.json'), 'w', encoding='utf-8') as f:
    json.dump(list(strings.ids), f, ensure_ascii=False, indent=0)
print('unique', len(strings.ids), 'chars', sum(map(len, strings.ids)))
