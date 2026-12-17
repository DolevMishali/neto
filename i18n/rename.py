"""Carry translations over when a Hebrew source string is reworded.

The dictionaries are keyed by the Hebrew text itself (see dictcheck.py), so editing
the Hebrew orphans its translations: the old key becomes "unused" and the new wording
shows up as "missing" in every language. This tool pairs those two sets by similarity
and, only with --apply, moves the translations to the new key in every dictionary.

    python3 i18n/rename.py            # report suggestions, change nothing
    python3 i18n/rename.py --apply    # apply the unambiguous, safe matches

A match is never applied when the numbers or the HTML tags changed between the old
and the new wording, when another old string is almost as similar (ambiguous), or
when a dictionary is missing the old key / already has the new one. Those are
reported for manual review instead: in a money app a stale figure is a trust bug,
not a translation detail.
"""
import argparse
import json
import os
import re
import sys
from collections import Counter
from difflib import SequenceMatcher

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import dictcheck  # noqa: E402
from jstok import HEB, Tok  # noqa: E402
from srcload import load  # noqa: E402

DICTS = [('en', 'dict.json'), ('ar', 'ar.json'), ('ru', 'ru.json'), ('am', 'am.json')]
TAG = re.compile(r'<[^>]*>')
PUNCT = re.compile(r'[^\w\s]', re.UNICODE)


# ---------------------------------------------------------------- used strings
def _unesc_str(raw):
    body = raw[1:-1]
    return re.sub(
        r'\\(u\{?[0-9a-fA-F]+\}?|.)',
        lambda m: {'n': '\n', 't': '\t'}.get(m.group(1), m.group(1))
        if not m.group(1).startswith('u')
        else chr(int(m.group(1)[1:].strip('{}'), 16)),
        body,
    )


def used_strings(root=ROOT):
    """The Hebrew keys the build looks up, in first-use order.

    Mirrors the extraction in build.py (JS strings and template chunks, markup text
    and attributes, the title, and the brand key) without writing dist/.
    Keep the two in step.
    """
    page = load(root)
    used = []

    def add(value):
        if value not in used:
            used.append(value)

    start = page.index('<script>') + len('<script>')
    end = page.index('</script>', start)
    js = page[start:end]
    tok = Tok(js)
    tok.run()
    for kind, st, en, _prev in tok.recs:
        raw = js[st:en]
        if not HEB.search(raw):
            continue
        if kind == 'str':
            before = js[max(0, st - 6):st].rstrip()
            if before.endswith('KZ(') or before.endswith('KZP('):
                continue  # Kol Zchut queries stay Hebrew, they are not translated
            add(_unesc_str(raw))
        else:
            add(raw.replace('\\`', '`').replace('\\$', '$').replace('\\\\', '\\'))

    markup = page[page.index('<body>') + len('<body>'):page.index('<script>')]
    markup = re.sub(r'<style>.*?</style>', '', markup, flags=re.S)

    def text_node(match):
        text = match.group(1)
        if not HEB.search(text):
            return match.group(0)
        key = text.strip()
        add('נטו\u2060' if key == 'נטו' else key)
        return match.group(0)

    def attribute(match):
        value = match.group(2)
        if HEB.search(value):
            add('נטו\u2060' if value == 'נטו' else value)
        return match.group(0)

    re.sub(r'>([^<]+)<', text_node, markup)
    re.sub(r'(\w[\w-]*)="([^"]*)"', attribute, markup)
    add(re.search(r'<title>(.*?)</title>', page).group(1))
    return used


# ---------------------------------------------------------------- matching
def normalize(text):
    """Text reduced to what wording similarity should compare: no tags, no punctuation."""
    return ' '.join(PUNCT.sub(' ', TAG.sub(' ', text)).split())


def similarity(old, new):
    """0..1 similarity between two Hebrew wordings."""
    a, b = normalize(old), normalize(new)
    if not a or not b:
        return 0.0
    score = SequenceMatcher(None, a, b).ratio()
    tokens_a, tokens_b = Counter(a.split()), Counter(b.split())
    shared = sum((tokens_a & tokens_b).values())
    if shared:
        score = max(score, 2 * shared / (sum(tokens_a.values()) + sum(tokens_b.values())))
        # "עבודה" -> "עבודה ופרנסה": every old word survived, only words were added.
        shorter, longer = (tokens_a, tokens_b) if sum(tokens_a.values()) <= sum(tokens_b.values()) else (tokens_b, tokens_a)
        if all(shorter[word] <= longer[word] for word in shorter) and sum(longer.values()) - sum(shorter.values()) <= 2:
            score = max(score, 0.78)
    return score


def review_reasons(old, new, dicts):
    """Why a match must not be applied automatically (empty list = safe)."""
    reasons = []
    if dictcheck._nums(old) != dictcheck._nums(new):
        reasons.append('numbers changed')
    if dictcheck._tags(old) != dictcheck._tags(new):
        reasons.append('HTML tags changed')
    for lang, dictionary in dicts.items():
        if old not in dictionary:
            reasons.append(f'no {lang} translation to carry over')
        if new in dictionary:
            reasons.append(f'{lang} already has the new wording')
    return reasons


def suggest(used, dicts, threshold=0.55, apply_threshold=0.70, margin=0.05):
    """Pair missing (new) strings with unused (old) ones, best matches first.

    Returns a list of dicts: old, new, score, reasons, ready. `ready` means the
    match may be applied: similar enough, unambiguous, and safe to carry over.
    Each old and each new string is used at most once.
    """
    base = dicts['en']
    missing = [key for key in used if key not in base]
    unused = [key for key in base if key not in set(used)]

    ranked = {}  # new -> [(score, old), ...] best first
    for new in missing:
        scored = sorted(((similarity(old, new), old) for old in unused), reverse=True)
        ranked[new] = [(score, old) for score, old in scored if score >= threshold]

    # Greedy one-to-one assignment, most confident pair first.
    pairs = sorted(
        ((ranked[new][0][0], new, ranked[new][0][1]) for new in missing if ranked[new]),
        reverse=True,
    )
    taken_old, taken_new, suggestions = set(), set(), []
    for score, new, old in pairs:
        if new in taken_new or old in taken_old:
            continue
        taken_new.add(new)
        taken_old.add(old)
        reasons = review_reasons(old, new, dicts)
        second = ranked[new][1][0] if len(ranked[new]) > 1 else 0.0
        ambiguous = score < 0.90 and score - second < margin
        if ambiguous:
            reasons.append('another old string is almost as similar')
        suggestions.append({
            'old': old,
            'new': new,
            'score': score,
            'reasons': reasons,
            'ready': score >= apply_threshold and not reasons,
        })
    return sorted(suggestions, key=lambda s: -s['score'])


def apply_suggestions(dicts, suggestions):
    """Move translations from old keys to new keys, in place, keeping key order."""
    ready = {s['old']: s['new'] for s in suggestions if s['ready']}
    for dictionary in dicts.values():
        moved = {}
        for key, value in dictionary.items():
            moved[ready.get(key, key)] = value
        dictionary.clear()
        dictionary.update(moved)
    return len(ready)


# ---------------------------------------------------------------- dictionaries
def load_dicts(here=HERE):
    dicts = {}
    for lang, filename in DICTS:
        path = os.path.join(here, filename)
        if os.path.exists(path):
            with open(path, encoding='utf-8') as f:
                dicts[lang] = json.load(f)
    return dicts


def save_dicts(dicts, here=HERE):
    for lang, filename in DICTS:
        if lang not in dicts:
            continue
        path = os.path.join(here, filename)
        with open(path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(json.dumps(dicts[lang], ensure_ascii=False, indent=0) + '\n')


def short(text, limit=90):
    text = ' '.join(text.split())
    return text if len(text) <= limit else text[:limit - 1] + '…'


def main(argv=None):
    parser = argparse.ArgumentParser(description='Carry translations over reworded Hebrew strings.')
    parser.add_argument('--apply', action='store_true', help='apply the ready matches (default: report only)')
    parser.add_argument('--threshold', type=float, default=0.55, help='minimum similarity to suggest (default 0.55)')
    args = parser.parse_args(argv)

    dicts = load_dicts()
    used = used_strings()
    suggestions = suggest(used, dicts, threshold=args.threshold)

    missing = [key for key in used if key not in dicts['en']]
    unused = [key for key in dicts['en'] if key not in set(used)]
    print(f'{len(missing)} new string(s) without a translation, {len(unused)} unused old string(s).')
    if not suggestions:
        print('No likely rewordings found. New strings need fresh translations; unused ones can be pruned.')
        return 0

    for s in suggestions:
        status = 'ready' if s['ready'] else 'review: ' + '; '.join(s['reasons'] or ['similarity below the apply threshold'])
        print(f"\n{s['score']:.2f}  [{status}]")
        print(f"  old: {short(s['old'])}")
        print(f"  new: {short(s['new'])}")
        if 'en' in dicts and s['old'] in dicts['en']:
            print(f"  en:  {short(dicts['en'][s['old']])}")

    ready = [s for s in suggestions if s['ready']]
    if args.apply:
        moved = apply_suggestions(dicts, suggestions)
        if moved:
            save_dicts(dicts)
        print(f'\nApplied {moved} rename(s) in {len(dicts)} dictionaries. '
              f'{len(suggestions) - moved} suggestion(s) left for manual review.')
        print('Re-run the strict build to verify: python3 i18n/build.py --strict')
    elif ready:
        print(f'\n{len(ready)} match(es) ready. Re-run with --apply to move their translations.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
