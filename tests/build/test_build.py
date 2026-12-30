"""Unit tests for the build tools in i18n/ (run: python -m unittest discover tests/build)."""
import json
import pathlib
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'i18n'))
import build
import dictcheck
import srcload
from jstok import Tok


def tokens(js):
    t = Tok(js)
    t.run()
    return [(kind, js[a:b]) for kind, a, b, _ in t.recs]


def js(source, **dicts):
    """The translated script, and the Hebrew strings in the order of their ids."""
    s = build.Strings(dicts)
    return build.translate_js(source, s), list(s.ids)


class Scanner(unittest.TestCase):
    def test_strings_and_comments(self):
        self.assertEqual(tokens("a('x'); // 'no'\n/* \"no\" */ b(\"y\\\"z\")"), [('str', "'x'"), ('str', '"y\\"z"')])

    def test_regex_is_not_a_string(self):
        self.assertEqual(tokens("""x.replace(/['"]/g, 'q'); return /'/.test('w')"""), [('str', "'q'"), ('str', "'w'")])
        self.assertEqual(tokens("s.split(/[/'\\]]/)"), [])

    def test_division_is_not_a_regex(self):
        self.assertEqual(tokens("a / b + 'x' / c; (1) / 2 + 'y'"), [('str', "'x'"), ('str', "'y'")])

    def test_nested_templates(self):
        src = "`a${ok ? `b${{ k: 'c' }.k}d` : ''}e`"
        self.assertEqual(tokens(src), [('tpl', 'a'), ('tpl', 'b'), ('str', "'c'"), ('tpl', 'd'), ('str', "''"), ('tpl', 'e')])

    def test_escaped_template(self):
        self.assertEqual(tokens(r'`a\`b\${c}`'), [('tpl', r'a\`b\${c}')])

    def test_unended_regex_is_reported(self):
        with self.assertRaises(ValueError):
            tokens("x = /abc\n'y'")


class Script(unittest.TestCase):
    def test_only_hebrew_is_replaced(self):
        self.assertEqual(js("a('שלום', 'hi', `x${b}שלום`)"), ('a(_t(0), \'hi\', `x${b}${_t(0)}`)', ['שלום']))

    def test_object_key(self):
        self.assertEqual(js("({ 'א': 1, b: c ? 'ב' : 'ג' })")[0], '({ [_t(0)]: 1, b: c ? _t(1) : _t(2) })')

    def test_kol_zchut_queries_stay_hebrew(self):
        self.assertEqual(js("KZ('דמי מחלה'); KZP('פנסיה'); f('פנסיה')"), ("KZ('דמי מחלה'); KZP('פנסיה'); f(_t(0))", ['פנסיה']))

    def test_escapes(self):
        self.assertEqual(js(r"a('ז\'רגון\nב\u05d0')")[1], ["ז'רגון\nבא"])

    def test_missing_translation_falls_back_to_hebrew(self):
        s = build.Strings({'en': {'כן': 'Yes'}})
        s.id('כן')
        s.id('לא')
        self.assertEqual(s.tables, {'he': ['כן', 'לא'], 'en': ['Yes', 'לא']})


class Markup(unittest.TestCase):
    def test_text_attributes_and_brand(self):
        s = build.Strings({'en': {}, 'ar': {}})
        out = build.translate_markup('<a title="עזרה" class="x"> בית </a><b>נטו</b><i>ok</i>', s)
        self.assertEqual(out, '<a title="{{2}}" class="x"> {{0}} </a><b>{{1}}</b><i>ok</i>')
        self.assertEqual([s.tables[c][1] for c in ('he', 'en', 'ar')], ['נטו', 'Neto', 'Neto'])

    def test_text_cannot_close_the_script(self):
        self.assertNotIn('</script>', build.js_json(['</script>']))


class Accounts(unittest.TestCase):
    URL = 'https://x.supabase.co'

    def test_a_secret_key_is_refused(self):
        old = lambda role: 'x.' + build.base64.urlsafe_b64encode(json.dumps({'role': role}).encode()).decode().rstrip('=') + '.x'  # noqa: E731
        for key in ('sb_secret_abc', old('service_role'), 'abc', ''):
            with self.assertRaises(SystemExit):
                build.accounts_config({'NETO_SUPABASE_URL': self.URL, 'NETO_SUPABASE_KEY': key})
        for key in ('sb_publishable_abc', old('anon')):
            self.assertEqual(build.accounts_config({'NETO_SUPABASE_URL': self.URL, 'NETO_SUPABASE_KEY': key}), {'url': self.URL, 'key': key})

    def test_half_an_environment_is_not_filled_in_from_the_file(self):
        for env in ({'NETO_SUPABASE_URL': self.URL}, {'NETO_SUPABASE_KEY': 'sb_publishable_abc'},
                    {'NETO_SUPABASE_URL': '', 'NETO_SUPABASE_KEY': 'sb_publishable_abc'}):
            with self.assertRaises(SystemExit):
                build.accounts_config(env)

    def test_the_public_app_has_no_accounts(self):
        page = build.build_files(Files.PAGE, build.Strings({'en': {}}))['index.html']
        self.assertIn('ACC=null', page)
        self.assertNotIn('supabase.co', page)


class Files(unittest.TestCase):
    PAGE = ('<head><title>שלום</title></head>\n<body>\n<!-- fail: x -->\n<div id="fail">תקלה</div>\n<!-- /fail -->\n'
            '<p>בית</p>\n<script>\n{\na(\'כן\');\n}\n</script>\n</body>')

    def test_each_language_has_its_own_file(self):
        en = {'שלום': 'Hello', 'תקלה': 'Failure', 'בית': 'Home', 'כן': 'Yes'}
        files = build.build_files(self.PAGE, build.Strings({'en': en}))
        self.assertEqual(sorted(files), ['app.js', 'index.html', 'lang/en.js', 'lang/he.js'])
        self.assertIn('Home', files['lang/en.js'])
        self.assertNotIn('Home', files['index.html'] + files['app.js'] + files['lang/he.js'])
        self.assertIn('Failure', files['index.html'])  # shown when the other files do not load

    def test_the_stamp_follows_the_texts(self):
        one, two = (build.build_files(self.PAGE, build.Strings({'en': {'בית': t}})) for t in ('Home', 'House'))
        stamp = [f['lang/he.js'][:30] for f in (one, two)]
        self.assertNotEqual(*stamp)


class Source(unittest.TestCase):
    def load(self, html, files):
        with tempfile.TemporaryDirectory() as d:
            src = pathlib.Path(d, 'src')
            src.mkdir()
            for name, text in {'index.html': html, **files}.items():
                (src / name).write_text(text, encoding='utf-8')
            return srcload.load(d)

    def test_files_are_joined_in_one_block(self):
        out = self.load('<link rel="stylesheet" href="a.css">\n<script src="a.js"></script>\n<script src="b.js"></script>\n',
                        {'a.css': 'p{}', 'a.js': 'const a = 1;', 'b.js': 'a;\n'})
        self.assertEqual(out, '<style>\np{}\n</style>\n<script>\n{\nconst a = 1;\na;\n}\n</script>\n')

    def test_a_split_list_of_scripts_fails(self):
        with self.assertRaises(SystemExit):
            self.load('<script src="a.js"></script><p></p><script src="a.js"></script>', {'a.js': ''})


class Dictionary(unittest.TestCase):
    def problems(self, d, used):
        return {k: len(v) for k, v in dictcheck.check(d, used).items() if v}

    def test_clean(self):
        self.assertEqual(self.problems({'<b>5,000</b> ש"ח': '<b>5000</b> shekels'}, ['<b>5,000</b> ש"ח']), {})

    def test_each_problem(self):
        d = {'א 5': 'a 6', '<b>ב</b>': 'b', 'ג': 'c'}
        self.assertEqual(self.problems(d, ['א 5', '<b>ב</b>', 'ד']), {'missing': 1, 'unused': 1, 'numbers': 1, 'tags': 1})

    def test_every_language_file_is_text_to_text(self):
        for path in build.dict_paths().values():
            with open(path, encoding='utf-8') as f:
                self.assertTrue(all(isinstance(v, str) for v in json.load(f).values()), path)


if __name__ == '__main__':
    unittest.main()
