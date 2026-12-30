"""Build the web app: src/ (Hebrew) -> dist/: index.html, app.js and lang/<code>.js for every language.

    python i18n/build.py             build, and report dictionary problems
    python i18n/build.py --strict    the same, and fail on any problem (CI)
    python i18n/build.py --prune     also delete dictionary entries the source no longer uses
    python i18n/build.py --accounts  the version with user accounts, into dist-accounts/ (see accounts_config)

How it works: the page is read as one document (srcload.py). Every Hebrew string in the script becomes
_t(id), and every Hebrew text or attribute in the body becomes {{id}} inside <template id="shellT">.
A small script in index.html picks the language and loads only that language's texts, then app.js,
which fills the template and starts the app.
"""
import base64
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import dictcheck
from jstok import HEB, Tok
from srcload import load

# More languages: i18n/<code>.json, keyed by the same Hebrew source text as dict.json (English).
EXTRA = ['ar', 'ru', 'am']
# The right-to-left languages; every other language is laid out left to right.
RTL = {'he', 'ar'}
# In markup the word נטו is the brand, not "net": it is keyed with an invisible U+2060 after it.
BRAND, BRAND_KEY = 'נטו', 'נטו\u2060'

# In index.html, after the markup: picks the language, then loads its texts and the app, in that order. Plain
# script tags and not fetch(), so the page also opens from a file. Every file carries the build's stamp: a stale
# copy of one of them (an old cache) would put the wrong text everywhere, so it counts as a failed load.
LOADER = '''const LANGS=%(langs)s,RTL_LANGS=%(rtl)s,BUILD='%(build)s',FAIL=%(fail)s,ACC=%(acc)s;
const LANG=(()=>{const rd=(r)=>{try{return JSON.parse(r||'{}')}catch(e){return {}}};let v=String(window.name).startsWith('neto-s:')?rd(window.name.slice(7)):null;if(!v)try{v=rd(localStorage.getItem('shekel-v1'))}catch(e){v={}}if(LANGS.includes(v.lang))return v.lang;if(v.ageSet!=null)return 'he';const m={he:'he',iw:'he',en:'en',ar:'ar',ru:'ru',am:'am'};let d=[];try{d=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language]}catch(e){}for(const l of d){const c=m[String(l||'').slice(0,2).toLowerCase()];if(c&&LANGS.includes(c))return c}return 'he'})();
const RTL=RTL_LANGS.includes(LANG);
const BK=RTL?'→':'←',FW=RTL?'←':'→';
document.documentElement.lang=LANG;document.documentElement.dir=RTL?'rtl':'ltr';
document.body.insertAdjacentHTML('afterbegin',FAIL[LANG]);
document.getElementById('failGo').onclick=()=>location.reload();
let TEXTS=[];
const netoTexts=(build,t)=>{if(build!==BUILD)throw new Error('Neto: texts of another build');TEXTS=t};
const _t=i=>TEXTS[i];
for(const f of [...(ACC?['vendor/supabase.js']:[]),'lang/'+LANG+'.js','app.js']){const s=document.createElement('script');s.src=f+'?v='+BUILD;s.async=false;s.onerror=()=>{document.getElementById('fail').hidden=false};document.body.appendChild(s)}
'''
# At the top of app.js: the shell markup, in the chosen language, then the app.
BOOT = '''if(BUILD!=='%(build)s'||!TEXTS.length)throw new Error('Neto: files of different builds');
document.title=_t(%(title)d);
document.body.insertAdjacentHTML('afterbegin',document.getElementById('shellT').innerHTML.replace(/\\{\\{(\\d+)\\}\\}/g,(m,i)=>_t(+i)));
'''
FAIL = re.compile(r'<!-- fail:.*?-->\n(.*?)\n<!-- /fail -->\n', re.S)


class Strings:
    """The Hebrew strings met so far: each one's id, and its text in every language."""

    def __init__(self, dicts):
        self.dicts = dicts  # language code -> {Hebrew: translation}
        self.ids = {}
        self.tables = {'he': [], **{c: [] for c in dicts}}

    def id(self, text):
        if text not in self.ids:
            self.ids[text] = len(self.ids)
            self.tables['he'].append(text)
            for code, d in self.dicts.items():
                self.tables[code].append(d.get(text, text))
        return self.ids[text]

    def brand_id(self):
        i = self.id(BRAND_KEY)
        for code, table in self.tables.items():
            table[i] = BRAND if code == 'he' else 'Neto'
        return i


def read_dict(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def write_dict(path, d):
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(d, ensure_ascii=False, indent=0) + '\n')


def dict_paths():
    """Language code -> its dictionary file (English is dict.json)."""
    paths = {'en': os.path.join(HERE, 'dict.json')}
    for code in EXTRA:
        path = os.path.join(HERE, code + '.json')
        if os.path.exists(path):
            paths[code] = path
    return paths


def unescape(literal):
    """The text of a quoted JS string literal (quotes included in the input)."""
    def one(m):
        e = m.group(1)
        if e.startswith('u'):
            return chr(int(e[1:].strip('{}'), 16))
        return {'n': '\n', 't': '\t'}.get(e, e)
    return re.sub(r'\\(u\{?[0-9a-fA-F]+\}?|.)', one, literal[1:-1])


def translate_js(js, strings):
    """Replace every Hebrew string and template chunk in the script with a _t(id) lookup."""
    tok = Tok(js)
    tok.run()
    out = []
    pos = 0
    for kind, start, end, prev in tok.recs:
        raw = js[start:end]
        if not HEB.search(raw):
            continue
        if kind == 'str':
            # Kol Zchut queries and page names stay in Hebrew in every language
            if js[max(0, start - 6):start].rstrip().endswith(('KZ(', 'KZP(')):
                continue
            i = strings.id(unescape(raw))
            after = end
            while js[after] in ' \t\n':
                after += 1
            is_key = js[after] == ':' and prev in ('{', ',')
            new = f'[_t({i})]' if is_key else f'_t({i})'
        else:
            i = strings.id(raw.replace('\\`', '`').replace('\\$', '$').replace('\\\\', '\\'))
            new = '${_t(%d)}' % i
        out += [js[pos:start], new]
        pos = end
    out.append(js[pos:])
    return ''.join(out)


def translate_markup(html, strings):
    """Replace Hebrew texts and attribute values in body markup with {{id}}."""
    def text(m):
        t = m.group(1)
        if not HEB.search(t):
            return m.group(0)
        k = t.strip()
        i = strings.brand_id() if k == BRAND else strings.id(k)
        return '>' + t.replace(k, '{{%d}}' % i) + '<'

    def attr(m):
        v = m.group(2)
        if not HEB.search(v):
            return m.group(0)
        i = strings.brand_id() if v == BRAND else strings.id(v)
        return m.group(1) + '="{{%d}}"' % i

    html = re.sub(r'>([^<]+)<', text, html)
    return re.sub(r'(\w[\w-]*)="([^"]*)"', attr, html)


def js_json(x):
    """JSON that is safe inside a <script>."""
    return json.dumps(x, ensure_ascii=False).replace('</', '<\\/')


def fill(html, table):
    """Markup with its {{id}} places filled from one language's texts."""
    return re.sub(r'\{\{(\d+)\}\}', lambda m: table[int(m.group(1))], html)


def accounts_config(env=os.environ, target='production'):
    """Address and publishable key of the Supabase project: from the environment (tests), or accounts.json (production, staging).
    Both are public, as they are part of the page. A secret key here would open the whole database: refuse it."""
    if 'NETO_SUPABASE_URL' in env or 'NETO_SUPABASE_KEY' in env:
        # never filled in from the file: an empty or forgotten one must not turn a test build into the real project's
        url, key = env.get('NETO_SUPABASE_URL', ''), env.get('NETO_SUPABASE_KEY', '')
    else:
        path = os.path.join(ROOT, 'accounts.json')
        conf = (read_dict(path) if os.path.exists(path) else {}).get(target) or {}
        url, key = conf.get('url', ''), conf.get('key', '')
    # http only for a Supabase that runs on this computer (tests)
    if not re.fullmatch(r'https://[a-z0-9.-]+|http://127\.0\.0\.1:\d+', url):
        sys.exit(f'accounts: set "url" of "{target}" in accounts.json (https://<project>.supabase.co)')
    if not key.startswith('sb_publishable_') and jwt_role(key) != 'anon':
        sys.exit('accounts: "key" must be the publishable key of the project, never a secret one')
    return {'url': url, 'key': key, **({'staging': True} if target == 'staging' else {})}


def headers_file(page, acc):
    """The _headers file for Cloudflare. Scripts run only from the site itself, plus the page's own inline ones (by
    hash), and the only outside address the page may talk to is the Supabase project."""
    inline = re.findall(r'<script(?: id="\w+")?>(.*?)</script>', page, re.S)
    hashes = ' '.join(f"'sha256-{base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()}'" for s in inline)
    csp = '; '.join([
        "default-src 'none'", f"script-src 'self' {hashes}", "style-src 'self' 'unsafe-inline'", "font-src 'self'",
        "img-src 'self' data: blob:", "media-src 'self'", "worker-src 'self' blob:", f"connect-src 'self' {acc['url']}",
        "form-action 'none'", "base-uri 'none'", "frame-ancestors 'none'",
    ])
    lines = [f'Content-Security-Policy: {csp}', 'X-Content-Type-Options: nosniff', 'Referrer-Policy: no-referrer',
             'X-Robots-Tag: noindex', 'Permissions-Policy: camera=(), microphone=(), geolocation=()']
    return '/*\n' + ''.join(f'  {x}\n' for x in lines)


def jwt_role(key):
    """The role inside an old-style Supabase key (anon or service_role)."""
    try:
        part = key.split('.')[1]
        return json.loads(base64.urlsafe_b64decode(part + '=' * (-len(part) % 4))).get('role')
    except (IndexError, ValueError, AttributeError):
        return None


def build_files(src, strings, acc=None):
    """The files of the app, {path: text}, from the source page with its CSS and scripts inlined.
    acc: the Supabase project, for the version with accounts."""
    body = src.index('<body>')
    script = src.index('<script>', body)
    js_start = script + len('<script>')
    js_end = src.index('</script>', js_start)

    js = translate_js(src[js_start:js_end], strings)
    markup = src[body + len('<body>'):script]
    fail = translate_markup(FAIL.search(markup).group(1), strings)
    markup = FAIL.sub('', markup)
    # styles inside the body stay outside the template
    parts = re.split(r'(<style>.*?</style>)', markup, flags=re.S)
    styles = [p for p in parts if p.startswith('<style>')]
    shell = ''.join(translate_markup(p, strings) for p in parts if not p.startswith('<style>'))
    title_id = strings.id(re.search(r'<title>(.*?)</title>', src).group(1))

    # the stamp changes whenever anything that must fit together does
    stamp = hashlib.sha256(json.dumps([js, shell, strings.tables, acc], ensure_ascii=False).encode()).hexdigest()[:12]
    loader = LOADER % {
        'langs': js_json(list(strings.tables)),
        'rtl': js_json(sorted(RTL)),
        'build': stamp,
        'fail': js_json({code: fill(fail, t) for code, t in strings.tables.items()}),
        'acc': js_json(acc),
    }
    page = ''.join([
        src[:body],
        '<body>\n', *styles, '\n<template id="shellT">', shell, '</template>\n',
        '<script>\n', loader, src[js_end:],
    ])
    if acc:
        # language and theme come from the device's own key (DEV_KEY in lib/store.js); search engines stay out
        page = page.replace("'shekel-v1'", "'neto-dev'").replace('<head>', '<head>\n<meta name="robots" content="noindex">', 1)
    files = {'index.html': page, 'app.js': BOOT % {'build': stamp, 'title': title_id} + js}
    if acc:
        files['_headers'] = headers_file(page, acc)
        files['config.js'] = f'const ACC = {js_json(acc)};\n'  # for the admin page (src/admin)
    for code, table in strings.tables.items():
        files[f'lang/{code}.js'] = f"netoTexts('{stamp}',{js_json(table)});\n"
    return files


def check_dicts(strings, prune):
    """Report the problems of every dictionary (see dictcheck.py); return how many there are."""
    used = set(strings.ids)
    total = 0
    for code, path in dict_paths().items():
        d = strings.dicts[code]
        problems = dictcheck.check(d, used)
        if prune and problems['unused']:
            keep = {k: v for k, v in d.items() if k in used}
            write_dict(path, keep)
            print(f'{code}: pruned', len(d) - len(keep), 'unused entries')
            problems['unused'] = []
        if code != 'en' and any(problems.values()):
            print(f'[{code}]')
        total += dictcheck.report(problems)
    return total


def main(args):
    strings = Strings({code: read_dict(path) for code, path in dict_paths().items()})
    acc = accounts_config(target='staging' if '--staging' in args else 'production') if '--accounts' in args else None
    files = build_files(load(ROOT), strings, acc)
    problems = check_dicts(strings, prune='--prune' in args)

    for name, text in files.items():
        out = os.path.join(ROOT, 'dist-accounts' if acc else 'dist', *name.split('/'))
        os.makedirs(os.path.dirname(out), exist_ok=True)
        with open(out, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)
    size = {name: len(text.encode()) // 1024 for name, text in files.items()}
    print('ok', len(strings.ids), 'strings;', ', '.join(f'{name} {kb} KB' for name, kb in size.items()))
    if problems and '--strict' in args:
        sys.exit(f'i18n: {problems} dictionary problem(s), see above')


if __name__ == '__main__':
    main(sys.argv[1:])
