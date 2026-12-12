"""Checks on i18n/dict.json against the strings the build actually uses.

The dictionary is keyed by the Hebrew source text (gettext style), so the source stays
readable Hebrew. The price is that a change to the Hebrew orphans its translation; these
checks make every such problem loud instead of silent:

  missing   used in the source, no English yet (the page falls back to Hebrew)
  unused    in the dictionary, no longer in the source (stale; --prune removes them)
  numbers   the English has different numbers than the Hebrew (money figures must match)
  tags      the English has different HTML tags than the Hebrew (broken markup)
"""
import json
import re
from collections import Counter

TAG = re.compile(r'</?([a-zA-Z][\w-]*)')
NUM = re.compile(r'\d[\d,.]*\d|\d')


def _nums(s):
    text = re.sub(r'<[^>]*>', ' ', s)
    out = Counter()
    for n in NUM.findall(text):
        n = n.replace(',', '').rstrip('.')
        if '.' in n:
            n = n.rstrip('0').rstrip('.')  # 544.50 == 544.5
        out[n] += 1
    return out


def _tags(s):
    return Counter(TAG.findall(s))


def check(D, used):
    """Problems as {kind: [message, ...]}. used: the Hebrew strings the build looked up."""
    used = set(used)
    show = lambda s: json.dumps(s, ensure_ascii=False)  # noqa: E731
    res = {'missing': [show(k) for k in used if k not in D],
           'unused': [show(k) for k in D if k not in used],
           'numbers': [], 'tags': []}
    for k in used:
        if k not in D:
            continue
        v = D[k]
        a, b = _nums(k), _nums(v)
        if a != b:
            res['numbers'].append(f'{show(k)[:80]}\n    only in Hebrew: {dict(a - b)}  only in English: {dict(b - a)}')
        a, b = _tags(k), _tags(v)
        if a != b:
            res['tags'].append(f'{show(k)[:80]}\n    only in Hebrew: {dict(a - b)}  only in English: {dict(b - a)}')
    return res


def report(res):
    """Print problems; return how many there are."""
    total = 0
    for kind, items in res.items():
        if not items:
            continue
        total += len(items)
        print(kind.upper(), len(items))
        for m in sorted(items):
            print('  ' + m)
    return total
