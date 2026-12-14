"""End-to-end checks for the built web app (dist/index.html). Fails on any JS error.

usage: python3 tests/e2e.py he|en|ar|ru|am        screenshots -> tests/out/

Checks:
  onboarding   a fresh visitor sees onboarding; a seeded profile skips it
  pages        every route renders its own page (title, not onboarding), with a screenshot
  fresh        the "new" and "coming soon" tags show on the tools page and the payslip upload
  lessons      every lesson can be played to the end
  persistence  a finished lesson survives a reload
  two tabs     progress saved in one tab is not overwritten by another tab's older copy
  language     the page has the language's lang and direction (rtl for he and ar), and how much
               Hebrew is left on screen in other languages
  axe          accessibility (WCAG 2.1 A/AA) on the main screens with axe-core, when
               node_modules/axe-core is installed; serious and critical findings fail
"""
import datetime
import os
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'dist' / 'index.html').as_uri()
OUT = ROOT / 'tests' / 'out'
KEY = 'shekel-v1'
CHROME = '/opt/pw-browsers/chromium'  # preinstalled in cloud sessions; otherwise Playwright's own

# route -> CSS selector that only that page renders (besides a non-empty <h1>)
PAGES = {
    '': '#app .ph', '#learn': '#app .ph', '#tools': '#app .ph', '#profile': '#app .ph',
    '#reels': '#app .reel', '#tool-refund': '#app h1', '#tool-money': '#app .mqq', '#tool-rguide': '#app [data-rgy]', '#tool-scam': '#app #scText', '#tool-mortgage': '#app input',
    '#tool-budget': '#app input', '#tool-rights': '#app h1', '#tool-slip': '#app input',
    '#tool-invest': '#app button', '#tool-compound': '#app input', '#tool-tax': '#app h1',
    '#tool-retire': '#app input', '#tool-jobq': '#app input', '#tool-gloss': '#app h1',
    '#cat-teen': '#app .topic', '#topic-tax': '#app .node', '#a11y': '#app .prose', '#privacy': '#app .prose',
}
NO_H1 = {'#reels'}
RTL = {'he', 'ar'}
AXE = ROOT / 'node_modules' / 'axe-core' / 'axe.min.js'
AXE_PAGES = ['', '#learn', '#tools', '#profile', '#tool-slip', '#tool-rights', '#topic-tax']


class Check:
    def __init__(self):
        self.failures = []

    def __call__(self, ok, what):
        if not ok:
            self.failures.append(what)
        return ok


def profile(lang):
    return {'lang': lang, 'ageSet': 1, 'age': 30, 'status': ['emp', 'student'], 'ints': [0, 4], 'opens': 3}


def seed(page, state):
    page.goto(URL)
    page.evaluate('([k, v]) => localStorage.setItem(k, JSON.stringify(v))', [KEY, state])
    page.reload()
    page.wait_for_timeout(400)


def stored(page):
    return page.evaluate('k => JSON.parse(localStorage.getItem(k) || "{}")', KEY)


def on_onboarding(page):
    return page.evaluate("!!document.querySelector('#app .ob')")


def play_lesson(page, lesson_id, max_steps=120):
    """Answer each question (cycling through options on retries) until the lesson closes."""
    page.evaluate('id => NETO.open(id)', lesson_id)
    page.wait_for_timeout(30)
    tries = {}
    for _ in range(max_steps):
        if page.evaluate("document.getElementById('lesson').hidden"):
            return True
        if page.query_selector('#lesson .done2'):
            page.click('#closeL')
            continue
        if page.query_selector('#lesson .opt:not([disabled])'):
            key = page.evaluate("document.querySelector('#lesson h2')?.textContent || ''")
            i = tries.get(key, 0)
            tries[key] = i + 1
            opts = page.query_selector_all('#lesson .opt')
            opts[i % len(opts)].click()
        act = page.query_selector('#act')
        if act and act.is_enabled():
            act.click()
        page.wait_for_timeout(15)
    return False


def check_onboarding(browser, lang, check):
    page = browser.new_page()
    page.goto(URL)
    page.evaluate('() => localStorage.clear()')
    page.reload()
    page.wait_for_timeout(400)
    check(on_onboarding(page), 'fresh visitor should see onboarding')
    # three steps; choosing both "employee" and "student" keeps both
    page.click('[data-obage]')
    page.click('[data-obnext]')
    page.click('[data-obst="emp"]')
    page.click('[data-obst="student"]')
    page.click('[data-obnext]')
    page.click('[data-obnext]')
    page.wait_for_timeout(500)  # debounced save
    page.reload()
    page.wait_for_timeout(400)
    st = stored(page).get('status')
    check(sorted(st or []) == ['emp', 'student'], f'onboarding: combined status not kept: {st}')
    check(not on_onboarding(page), 'onboarding: finished onboarding shows again after reload')
    seed(page, profile(lang))
    check(not on_onboarding(page), 'seeded profile should skip onboarding')
    page.close()


def check_pages(page, lang, check):
    for route, marker in PAGES.items():
        page.goto(URL + route)
        page.wait_for_timeout(400)
        name = route.strip('#') or 'home'
        check(not on_onboarding(page), f'{name}: shows onboarding instead of the page')
        check(page.query_selector(marker) is not None, f'{name}: missing {marker}')
        if route not in NO_H1:
            h1 = page.evaluate("document.querySelector('#app h1')?.textContent.trim() || ''")
            check(bool(h1), f'{name}: empty <h1>')
        page.screenshot(path=str(OUT / f'{lang}_{name}.png'), full_page=True)


def check_fresh(page, check):
    """the "new" and "coming soon" tags (src/js/ui/fresh.js) show where they should"""
    page.goto(URL + '#tools')
    page.wait_for_timeout(400)
    new = page.locator('#app .ntag:not(.soon)').count()
    if datetime.date.today().isoformat() <= '2027-01-31':
        check(new == 3, f'fresh: {new} "new" tags on the tools page, expected 3')
    page.goto(URL + '#tool-slip')
    page.wait_for_timeout(400)
    check(page.locator('#app .drop .ntag.soon').count() == 1, 'fresh: no "coming soon" tag on the photo upload')


def check_lessons(page, check):
    ids = page.evaluate('NETO.lessons()')
    for lid in ids:
        check(play_lesson(page, lid), f'lesson {lid}: stuck')
    return ids


def check_persistence(page, lesson_id, check):
    page.reload()
    page.wait_for_timeout(400)
    check(lesson_id in stored(page).get('done', {}), f'lesson {lesson_id}: progress lost after reload')


def check_tool_answers(page, check):
    """Answers in the refund and rights tools survive a reload."""
    page.evaluate("() => { location.hash = 'tool-refund' }")
    page.wait_for_timeout(300)
    page.click('[data-rf="1"]')
    page.evaluate("() => { location.hash = 'tool-rights' }")
    page.wait_for_timeout(300)
    page.click('[data-ev]')
    page.wait_for_timeout(500)  # debounced save
    page.reload()
    page.wait_for_timeout(400)
    s = stored(page)
    check(s.get('rf', [None, None])[1] is True, 'refund tool: answer lost after reload')
    check(len(s.get('ev', [])) == 1, 'rights tool: chosen event lost after reload')
    page.evaluate("() => { location.hash = 'tool-refund' }")
    page.wait_for_timeout(300)
    check(page.get_attribute('[data-rf="1"]', 'aria-checked') == 'true', 'refund tool: saved answer not shown')
    # money on the table: one question at a time; a "yes" is saved, a "no" is not
    page.evaluate("() => { location.hash = 'tool-money' }")
    page.wait_for_timeout(300)
    if page.locator('[data-mqre]').count():
        page.click('[data-mqre]')
    page.click('[data-mqa="1"]')
    page.click('[data-mqa="0"]')
    page.wait_for_timeout(500)  # debounced save
    check(len(stored(page).get('mq', [])) == 1, f"money tool: answers not saved: {stored(page).get('mq')}")
    check(page.locator('#mqQ').count() == 1, 'money tool: third question not shown')
    # refund tracker: employers, a document and the status of the oldest open year survive a reload
    page.evaluate("() => { location.hash = 'tool-rguide' }")
    page.wait_for_timeout(300)
    y = page.get_attribute('[data-rgy]', 'data-rgy')
    page.evaluate(f"() => document.querySelector('[data-rgy=\"{y}\"]').open = true")
    warns = lambda: page.locator(f'[data-rgy="{y}"] .flag.warn').count()  # noqa: E731
    page.click(f'[data-rge="{y}:1"]')
    before = warns()
    page.click(f'[data-rge="{y}:2"]')
    check(warns() == before + 1, 'refund tracker: no debt warning for two employers')
    page.click(f'[data-rgg="{y}:106"]')
    page.click(f'[data-rgs="{y}:2"]')
    page.wait_for_timeout(500)  # debounced save
    page.reload()
    page.wait_for_timeout(400)
    g = (stored(page).get('rg') or {}).get(y, {})
    check(g.get('e') == 2 and g.get('s') == 2 and g.get('g', {}).get('106') == 1, f'refund tracker: year {y} lost after reload: {g}')
    page.evaluate(f"() => document.querySelector('[data-rgy=\"{y}\"]').open = true")
    check(page.get_attribute(f'[data-rgs="{y}:2"]', 'aria-checked') == 'true', 'refund tracker: saved status not shown')


def check_backup(browser, lang, check):
    """Back up, reset, restore from the pasted backup: progress comes back."""
    ctx = browser.new_context(accept_downloads=True)
    page = ctx.new_page()
    seed(page, {**profile(lang), 'done': {'tax-0': 1}, 'xp': 30})
    page.evaluate("() => { location.hash = 'profile' }")
    page.wait_for_timeout(300)
    with page.expect_download() as d:
        page.click('[data-backup]')
    text = pathlib.Path(d.value.path()).read_text(encoding='utf-8')
    page.click('[data-reset]')
    page.click('[data-shok]')
    page.wait_for_timeout(400)
    if not check('tax-0' not in stored(page).get('done', {}), 'backup: reset did not clear progress'):
        ctx.close()
        return
    page.click('[data-restore]')
    page.fill('#bkText', text)
    page.click('[data-shok]')
    page.wait_for_timeout(400)
    s = stored(page)
    check('tax-0' in s.get('done', {}) and s.get('xp') == 30, 'backup: restore did not bring progress back')
    page.click('[data-restore]')
    page.fill('#bkText', '{"not": "a backup"}')
    page.click('[data-shok]')
    page.wait_for_timeout(300)
    check('tax-0' in stored(page).get('done', {}), 'backup: a bad backup changed the progress')
    ctx.close()


def check_two_tabs(browser, lang, check):
    """Tab B finishes a lesson; tab A, holding an older copy with a pending save, must not erase it."""
    ctx = browser.new_context()
    a, b = ctx.new_page(), ctx.new_page()
    seed(a, profile(lang))
    b.goto(URL)
    b.wait_for_timeout(400)
    lesson = b.evaluate('NETO.lessons()[0]')
    play_lesson(b, lesson)
    a.evaluate("() => { location.hash = 'cat-home' }")  # same document: tab A keeps its older copy of S
    a.wait_for_timeout(200)
    seg = a.query_selector('[data-hm]')  # a debounced save, still pending when the page unloads
    if not check(seg is not None, 'two tabs: housing page did not render in tab A'):
        ctx.close()
        return
    seg.click()
    a.reload()
    a.wait_for_timeout(400)
    check(lesson in stored(a).get('done', {}), 'two tabs: progress from the other tab was overwritten')
    ctx.close()


def check_artifact_download(browser, lang, check):
    """Inside the Claude artifact frame a backup goes through claude.use('downloads');
    without that capability it falls back to copying the text."""
    for granted in (True, False):
        ctx = browser.new_context()
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
        ctx.add_init_script(
            "window.claude = { use: (n) => Promise.resolve(n === 'downloads' && %s ? "
            "{ save: (r) => { window.__saved = r.filename + ':' + r.data.length; return Promise.resolve({ status: 'saved' }); } }"
            " : null) };" % ('true' if granted else 'false'))
        page = ctx.new_page()
        seed(page, profile(lang))
        page.evaluate("() => { location.hash = 'profile' }")
        page.wait_for_timeout(300)
        page.click('[data-backup]')
        page.wait_for_timeout(300)
        if granted:
            saved = page.evaluate('window.__saved || ""')
            check(saved.startswith('neto-backup-') and saved.endswith(tuple('0123456789')), f'artifact: backup not saved through the capability: {saved!r}')
        else:
            text = page.evaluate('navigator.clipboard.readText()')
            check('"app":"neto"' in text, 'artifact without downloads: backup was not copied instead')
        ctx.close()


def check_slip_terms(page, check):
    """Payslip check, more terms: an unclear line keeps the rebuilt net open; classified as a
    deduction it explains the gap; "why?" opens a locked lesson as a preview and coming back
    keeps the input; "clear" removes it."""
    page.evaluate("() => { location.hash = 'tool-slip' }")
    page.wait_for_timeout(300)
    page.click('#slipSample')
    page.evaluate("() => { document.getElementById('slipX').open = true }")
    page.click('[data-xadd]')
    page.fill('[data-xl="0"] [data-xk="label"]', 'ועד')
    page.fill('[data-xl="0"] [data-xk="amount"]', '50')
    page.click('#slipGo')
    page.wait_for_timeout(300)
    kp = page.locator('.recbox .kpis b')
    check(kp.count() == 3 and '8,152.88' in kp.nth(0).inner_text(), 'slip terms: reported net missing')
    check(not any(ch.isdigit() for ch in kp.nth(1).inner_text()), 'slip terms: an unclear line should leave the rebuilt net unknown')
    check(page.locator('#slipAsk').count() == 1, 'slip terms: no question for payroll about the unclear line')
    page.select_option('[data-xl="0"] [data-xk="kind"]', 'ded')
    page.click('#slipGo')
    page.wait_for_timeout(300)
    check('8,102.88' in kp.nth(1).inner_text() and '50' in kp.nth(2).inner_text(), f'slip terms: deduction not counted: {kp.nth(1).inner_text()} / {kp.nth(2).inner_text()}')
    # the global split: 9,370.88 agreed including 370.88 global matches base 9,000 + overtime 370.88
    page.fill('[data-x="agreed"]', '9370.88')
    page.fill('[data-x="global"]', '370.88')
    page.click('[data-xinc="1"]')
    page.click('#slipGo')
    page.wait_for_timeout(300)
    check(page.locator('.recbox .tri').count() == 1, 'slip terms: split-pay box missing')
    why = page.locator('.recbox [data-why]').first
    lesson = why.get_attribute('data-why')
    before = stored(page).get('xp')
    why.click()
    page.wait_for_timeout(300)
    check(page.is_visible('#lesson'), f'slip terms: "why" did not open {lesson}')
    page.evaluate('NETO.back()')
    page.wait_for_timeout(300)
    check(page.input_value('[data-f="gross"]') == '9820.88', 'slip terms: input lost after the lesson')
    check(stored(page).get('xp') == before, 'slip terms: opening a lesson from the tool must not add points')
    page.click('#slipClear')
    page.wait_for_timeout(200)
    check(page.input_value('[data-f="gross"]') == '' and page.locator('#slipRes *').count() == 0, 'slip terms: clear left data on the page')


def check_language(page, lang, check):
    """lang and dir on <html>; Hebrew letters left on screen in another language are reported."""
    page.goto(URL)
    page.wait_for_timeout(300)
    got = page.evaluate('[document.documentElement.lang, document.documentElement.dir]')
    check(got == [lang, 'rtl' if lang in RTL else 'ltr'], f'language: html lang/dir is {got}')
    if lang == 'he':
        return
    left = {}
    for route in PAGES:
        page.goto(URL + route)
        page.wait_for_timeout(250)
        # text marked lang="he" (the language picker's own name) is Hebrew on purpose
        n = page.evaluate("""() => { const w = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT);
          let n = 0, t; while ((t = w.nextNode())) { if (t.parentElement.closest('[lang=he]')) continue;
          n += (t.data.match(/[\\u0590-\\u05FF]/g) || []).length } return n }""")
        if n:
            left[route or '#home'] = n
    print(f'{lang}: Hebrew letters left on screen: {left or "none"}')


def check_axe(page, lang, check):
    """axe-core on the main screens; serious and critical violations fail."""
    if not AXE.exists():
        print(f'{lang}: axe skipped (npm install axe-core to run it)')
        return
    src = AXE.read_text(encoding='utf-8')
    seen = {}
    # the entry animation fades content in; measure colours as they end up, not halfway through the fade
    page.emulate_media(reduced_motion='reduce')
    for route in AXE_PAGES:
        page.goto(URL + route)
        page.wait_for_timeout(300)
        page.add_script_tag(content=src)
        res = page.evaluate("""() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
          .then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, t: v.nodes[0] && v.nodes[0].target.join(' '),
            d: v.nodes.slice(0, 6).map(n => { const c = (n.any[0] || {}).data || {}; return n.target.join(' ') + (c.contrastRatio ? ` ${c.fgColor} on ${c.bgColor} = ${c.contrastRatio}` : '') }) })))""")
        for v in res:
            for d in v['d']:
                print(f"{lang}: axe {v['id']} {route or '#home'}: {d}")
            seen.setdefault((v['id'], v['impact']), []).append(f"{route or '#home'} x{v['n']} {v['t']}")
    for (rule, impact), where in sorted(seen.items()):
        print(f'{lang}: axe {impact} {rule}: {"; ".join(where[:3])}')
        check(impact not in ('serious', 'critical'), f'axe {impact}: {rule} on {", ".join(w.split()[0] for w in where)}')
    if not seen:
        print(f'{lang}: axe found nothing on {len(AXE_PAGES)} screens')
    page.emulate_media(reduced_motion='no-preference')


def run(lang):
    OUT.mkdir(parents=True, exist_ok=True)
    check = Check()
    with sync_playwright() as p:
        opts = {'executable_path': CHROME} if os.path.exists(CHROME) else {}
        browser = p.chromium.launch(**opts)
        errors = []
        browser.on('disconnected', lambda *_: None)
        page = browser.new_page(viewport={'width': 390, 'height': 844})
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/fonts.googleapis.com/**', lambda r: r.abort())

        check_onboarding(browser, lang, check)
        seed(page, profile(lang))
        ids = check_lessons(page, check)
        if ids:
            check_persistence(page, ids[0], check)
        check_pages(page, lang, check)
        check_fresh(page, check)
        check_language(page, lang, check)
        check_axe(page, lang, check)
        check_tool_answers(page, check)
        check_slip_terms(page, check)
        check_backup(browser, lang, check)
        check_artifact_download(browser, lang, check)
        check_two_tabs(browser, lang, check)
        browser.close()

    for e in errors[:5]:
        check(False, f'JS error: {e}')
    print(f'{lang}: {len(ids)} lessons, {len(PAGES)} pages, {len(check.failures)} failures')
    for f in check.failures:
        print('  FAIL', f)
    if check.failures:
        sys.exit(1)


if __name__ == '__main__':
    run(sys.argv[1] if len(sys.argv) > 1 else 'he')
