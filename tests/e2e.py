"""End-to-end checks for the built web app (dist/index.html). Fails on any JS error.

usage: python3 tests/e2e.py he|en|ar|ru|am        screenshots -> tests/out/

Checks:
  onboarding   a fresh visitor sees onboarding; a seeded profile skips it
  ages         "up to 17" asks for the exact age; the statuses offered fit the age, also after the age changes
  lesson moves a swipe goes the right way for the language, focus moves to each new card, answers change places
  first screen the phone's language, a language row and a class-code button on the first screen
  pages        every route renders its own page (title, not onboarding), with a screenshot
  fresh        the "new" and "coming soon" tags show on the tools page and the payslip upload
  lessons      every lesson can be played to the end
  persistence  a finished lesson survives a reload
  tool link    the tool link on a lesson's finish screen opens the tool, and the page can be used
  payslip pdf  a PDF payslip is read by the bundled pdf.js (no outside server)
  no outside   the app makes no request to any outside server (fonts and pdf.js are bundled)
  topic test   locked until a topic's lessons are done, offered after its last lesson, scored and
               recorded, weak lessons shown, a retake asks other questions first
  two tabs     progress saved in one tab is not overwritten by another tab's older copy
  hostile      a backup with markup in it runs nothing, and a damaged one breaks no page
  crash        a page that fails to draw, or a failed start, shows a message with a way out
  language     the page has the language's lang and direction (rtl for he and ar), and how much
               Hebrew is left on screen in other languages
  axe          accessibility (WCAG 2.1 A/AA) on the main screens with axe-core, when
               node_modules/axe-core is installed; serious and critical findings fail
"""
import datetime
import json
import os
import pathlib
import re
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
    '#cat-teen': '#app .topic', '#topic-tax': '#app .node', '#path': '#app .node', '#a11y': '#app .prose', '#privacy': '#app .prose', '#terms': '#app .prose',
}
NO_H1 = {'#reels'}
RTL = {'he', 'ar'}
AXE = ROOT / 'node_modules' / 'axe-core' / 'axe.min.js'
AXE_PAGES = ['', '#learn', '#tools', '#profile', '#tool-slip', '#tool-rights', '#topic-tax', '#path']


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
    page.click('[data-obage="30"]')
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


def check_ages(browser, lang, check):
    """Onboarding: "up to 17" opens the exact ages and the step waits for one; the second step offers only
    statuses that fit the age (a 12-year-old is not offered "retired"), also when the age changes afterwards."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    seed(page, {'lang': lang})
    offered = lambda: page.evaluate("[...document.querySelectorAll('[data-obst]')].map(b => b.dataset.obst)")  # noqa: E731
    page.click('[data-obage="0"]')
    page.click('[data-obnext]')
    check(page.query_selector('#obAge') is not None, 'ages: "up to 17" went on without an exact age')
    check(bool(page.inner_text('#obErr').strip()), 'ages: no message asking for the exact age')
    page.screenshot(path=str(OUT / f'{lang}_onb_teen.png'), full_page=True)
    axe_here(page, lang, check, 'onboarding, exact age')
    for age, want in [(12, ['pupil']), (15, ['emp', 'pupil']), (17, ['emp', 'student', 'pupil'])]:
        page.click(f'.ageteen [data-obage="{age}"]')
        page.click('[data-obnext]')
        check(offered() == want, f'ages: at {age} the statuses are {offered()}')
        page.screenshot(path=str(OUT / f'{lang}_onb_status_{age}.png'), full_page=True)
        page.click('[data-obback]')
    # retired at 58, then back to 14: "retired" is dropped, "employee" stays
    page.click('[data-obage="58"]')
    page.click('[data-obnext]')
    check(offered() == ['emp', 'self', 'student', 'retired'], f'ages: at 58 the statuses are {offered()}')
    page.click('[data-obst="retired"]')
    page.click('[data-obst="emp"]')
    page.click('[data-obback]')
    page.click('[data-obage="0"]')
    page.click('.ageteen [data-obage="14"]')
    for _ in range(3):
        page.click('[data-obnext]')
    page.wait_for_timeout(500)
    st = stored(page)
    check(st.get('age') == 14 and st.get('status') == ['emp'], f"ages: saved {st.get('age')}, {st.get('status')}")
    # counts go by age: the learn page, the profile and the topic cards agree
    page.evaluate("() => { location.hash = 'profile' }")
    page.wait_for_timeout(300)
    total = page.evaluate("+document.querySelectorAll('#app .stats3 b')[1].textContent.split('/')[1]")
    check(60 < total < 150, f'ages: the profile counts {total} lessons for a 14-year-old')
    page.evaluate("() => { location.hash = 'learn' }")
    page.wait_for_timeout(300)
    check(str(total) in page.inner_text('#app .ph small'), 'ages: learn and profile count different lessons')
    page.close()


def check_lesson_moves(browser, lang, check):
    """In a lesson: swiping towards the start of the line goes on, the other way goes back; each new card and
    question takes focus and Enter goes on from there; the right answer is not always in the same place."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True)
    page = ctx.new_page()
    seed(page, {**profile(lang), 'age': 15, 'status': ['pupil']})
    on = 140 if lang in RTL else -140
    swipe = lambda dx: page.evaluate("""dx => { const el = document.getElementById('lbody');
      const f = (t, x) => { const p = new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 });
        el.dispatchEvent(new TouchEvent(t, { bubbles: true, touches: t === 'touchend' ? [] : [p], changedTouches: [p] })) };
      f('touchstart', 200); f('touchend', 200 + dx) }""", dx)  # noqa: E731
    head = lambda: page.evaluate("document.querySelector('#stepBox h2').textContent")  # noqa: E731
    focused = lambda: page.evaluate("document.activeElement === document.querySelector('#stepBox h2')")  # noqa: E731
    page.evaluate("NETO.open('youth-0')")
    page.wait_for_timeout(100)
    first = head()
    check(focused(), 'moves: the first card did not take focus')
    swipe(on)
    second = head()
    check(second != first, 'moves: a forward swipe did not go on')
    check(focused(), 'moves: the next card did not take focus')
    swipe(-on)
    check(head() == first, 'moves: a backward swipe did not go back')
    page.keyboard.press('Enter')
    check(head() == second, 'moves: Enter on the heading did not go on')
    for _ in range(20):
        if page.query_selector('#lesson .opt'):
            break
        page.keyboard.press('Enter')
    check(page.query_selector('#lesson .opt') is not None and focused(), 'moves: the question did not take focus')
    page.screenshot(path=str(OUT / f'{lang}_lesson_question.png'))
    axe_here(page, lang, check, 'lesson question')
    page.evaluate('NETO.back()')
    # answers come in a random order: over these lessons the right one is first, second and last
    seen = set()
    for lid in [i for i in page.evaluate('NETO.lessons()') if i.startswith(('youth-', 'pocket-'))]:
        page.evaluate('id => NETO.open(id)', lid)
        for _ in range(60):
            if page.query_selector('#lesson .done2') or page.evaluate("document.getElementById('lesson').hidden"):
                break
            if page.query_selector('#lesson .opt:not([disabled])'):
                page.click('#lesson .opt')
                page.click('#act')
                at = page.evaluate("[...document.querySelectorAll('#lesson .opt')].findIndex(b => b.classList.contains('ok'))")
                if page.locator('#lesson .opt').count() == 3:
                    seen.add(at)
            page.click('#act')
        page.evaluate('NETO.back()')
    check(seen == {0, 1, 2}, f'moves: the right answer was only in places {sorted(seen)}')
    ctx.close()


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


def check_fast_nav(page, check):
    """Quick taps between screens skip view transitions; that must not raise errors (QA 21.12)."""
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(URL)
    page.wait_for_timeout(400)
    for h in ['learn', 'tools', 'profile', 'topic-tax', 'path', '', 'learn', 'tool-tax']:
        page.evaluate('h => { location.hash = h }', h)
        page.wait_for_timeout(40)
    page.wait_for_timeout(800)
    check(not errs, f'fast navigation: page errors: {errs[:2]}')
    check(bool(page.evaluate("document.querySelector('#app h1')?.textContent.trim()")), 'fast navigation: last screen did not render')


def check_lessons(page, check):
    ids = page.evaluate('NETO.lessons()')
    for lid in ids:
        check(play_lesson(page, lid), f'lesson {lid}: stuck')
    return ids


def check_persistence(page, lesson_id, check):
    page.reload()
    page.wait_for_timeout(400)
    check(lesson_id in stored(page).get('done', {}), f'lesson {lesson_id}: progress lost after reload')


def answer_all(page, max_steps=60):
    """click the first option of every question until the finish screen shows"""
    for _ in range(max_steps):
        if page.query_selector('#lesson .done2'):
            return True
        if page.query_selector('#lesson .opt:not([disabled])'):
            page.query_selector('#lesson .opt').click()
        page.click('#act')
        page.wait_for_timeout(15)
    return False


def check_lesson_tool_link(page, check):
    """The "try it on your own numbers" link on a lesson's finish screen closes the lesson and
    opens the tool; the page behind the lesson must not stay inert (audit A1)."""
    page.evaluate("() => { location.hash = 'topic-pension' }")
    page.wait_for_timeout(300)
    page.evaluate("id => NETO.open(id)", 'pension-0')
    page.wait_for_timeout(50)
    if not check(answer_all(page), 'tool link: lesson pension-0 did not reach its finish screen'):
        return
    link = page.query_selector('#lesson .nextt[data-closeto]')
    if not check(link is not None, 'tool link: no tool link on the finish screen of pension-0'):
        return
    link.click()
    page.wait_for_timeout(400)
    check(page.evaluate("document.getElementById('lesson').hidden"), 'tool link: lesson still shown')
    check(page.evaluate("location.hash") == '#tool-retire', f'tool link: opened {page.evaluate("location.hash")}, expected #tool-retire')
    inert = page.evaluate("[document.getElementById('app').inert, !!document.getElementById('tabbar')?.inert]")
    check(inert == [False, False], f'tool link: page behind the lesson is still inert (app, tabbar): {inert}')
    try:
        page.click('#app input[data-rt="sal"]', timeout=2000)
        page.fill('#app input[data-rt="sal"]', '15000')
    except Exception as e:  # any failure here means the tool cannot be used
        check(False, f'tool link: cannot type in the tool after the lesson: {e}')


def check_teen_age(browser, lang, check):
    """For a 16-year-old, a lesson meant for 18 and up holds back neither the lessons after it nor the topic
    test (bills: lesson 0 from 18, lessons 1 and 2 from 16); the age entered in onboarding grows with time."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    teen = {**profile(lang), 'age': 16, 'status': ['pupil'], 'ints': []}
    seed(page, teen)
    page.wait_for_timeout(400)  # debounced save of the day the age counts from
    check(bool(stored(page).get('ageAt')), 'age: an age saved without its day did not get one')
    page.goto(URL + '#topic-bills')
    page.wait_for_timeout(400)
    check(page.query_selector('#app .node[data-go="bills-1"]') is not None, 'teen: a lesson for 16 waits for one for 18')
    seed(page, {**teen, 'done': {'bills-1': 100, 'bills-2': 100}})
    page.goto(URL + '#topic-bills')
    page.wait_for_timeout(400)
    check(page.query_selector('#app [data-exam]') is not None, 'teen: the topic test waits for a lesson for 18')
    seed(page, {**teen, 'ageAt': '2000-01-01'})
    page.wait_for_timeout(400)
    st = stored(page)
    check(st.get('age', 0) >= 42 and st.get('ageAt', '') > '2025', f'age: did not grow with time: {st.get("age")}, {st.get("ageAt")}')
    page.close()


def check_exam(browser, lang, check):
    """the end-of-topic test (src/js/lesson/exam.js, src/js/lib/exam.js)"""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    seed(page, profile(lang))
    ids = page.evaluate('NETO.lessons()')
    by = {}
    for lid in ids:
        by.setdefault(lid.rsplit('-', 1)[0], []).append(lid)
    # a topic with enough lessons for two tests with no question in common
    t = next(k for k, v in by.items() if len(v) >= 7)
    ls = by[t]
    # locked: not every lesson is done
    seed(page, {**profile(lang), 'done': {lid: 100 for lid in ls[:-1]}})
    page.goto(URL + f'#topic-{t}')
    page.wait_for_timeout(400)
    check(page.query_selector('#app #utH') is not None, f'exam: no test part on topic {t}')
    check(page.query_selector('#app [data-exam]') is None, f'exam: test {t} open before its lessons are done')
    # the last lesson's finish screen leads to the test
    page.evaluate('id => NETO.open(id)', ls[-1])
    page.wait_for_timeout(30)
    for _ in range(80):
        if page.query_selector('#lesson .done2'):
            break
        if page.query_selector('#lesson .opt:not([disabled])'):
            page.query_selector('#lesson .opt').click()
        page.click('#act')
        page.wait_for_timeout(15)
    check(page.query_selector('#lesson .done2 .nextr') is not None, 'exam: last lesson does not show the test as next')
    page.click('#act')
    page.wait_for_timeout(100)
    check(page.evaluate("!document.getElementById('lesson').hidden"), 'exam: test did not open from the last lesson')
    check(answer_all(page), f'exam: test {t} stuck')
    check(page.query_selector('#lesson .clsres') is not None, 'exam: no result screen')
    r1 = (stored(page).get('ut') or {}).get(t) or {}
    n = len(r1.get('prev') or [])
    check(r1.get('tries') == 1 and 5 <= n <= 10, f'exam: test not recorded: {r1}')
    check(r1.get('pass') is None or r1.get('best', 0) >= 70, f'exam: passed below 70%: {r1}')
    page.screenshot(path=str(OUT / f'{lang}_exam_result.png'), full_page=True)
    axe_here(page, lang, check, 'topic test result')
    page.click('#act')
    page.wait_for_timeout(400)
    check(page.evaluate('location.hash') == f'#topic-{t}', 'exam: "back to topic" did not go to the topic')
    check(page.query_selector('#app [data-exam]') is not None, 'exam: no retake button')
    if r1.get('weak') and not r1.get('pass'):
        check(page.locator('#app .lines [data-go]').count() == len(r1['weak']), 'exam: weak lessons not listed on the topic page')
    page.screenshot(path=str(OUT / f'{lang}_exam_topic.png'), full_page=True)
    axe_here(page, lang, check, 'topic page with test')
    # retake: other questions first
    page.click('#app [data-exam]')
    page.wait_for_timeout(100)
    check(answer_all(page), f'exam: retake {t} stuck')
    r2 = stored(page)['ut'][t]
    check(r2.get('tries') == 2, f'exam: retake not counted: {r2}')
    check(not set(r1.get('prev') or []) & set(r2.get('prev') or []), 'exam: retake repeated questions')
    page.click('#act')
    page.wait_for_timeout(300)
    # passed: the topic list says so, and the last lesson no longer leads to the test
    st = stored(page)
    st['ut'][t]['pass'] = '2026-12-16'
    st['ut'][t]['best'] = 90
    seed(page, st)
    page.goto(URL + f'#topic-{t}')
    page.wait_for_timeout(400)
    check(page.query_selector('#app .kv2 .okc') is not None, 'exam: passed test not shown on the topic page')
    for e in errors[:5]:
        check(False, f'exam: JS error: {e}')
    page.close()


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
    ut = {'tax': {'best': 80, 'last': 80, 'tries': 1, 'prev': [], 'weak': [], 'pass': '2026-12-20'}}
    seed(page, {**profile(lang), 'done': {'tax-0': 1}, 'xp': 30, 'ut': ut, 'bud': {'inc': '9000', 'v': {}}, 'rw': {'r1': 1}})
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
    s = stored(page)
    left = [k for k in ('ut', 'bud', 'rw', 'ach') if s.get(k)]
    check(not left, f'reset: still there after a reset: {left}')
    check(s.get('age') == 30 and s.get('status') == ['emp', 'student'], 'reset: the profile was cleared')
    page.click('[data-restore]')
    page.fill('#bkText', text)
    page.click('[data-shok]')
    page.wait_for_timeout(400)
    s = stored(page)
    check('tax-0' in s.get('done', {}) and s.get('xp') == 30 and s.get('ut') == ut, 'backup: restore did not bring progress back')
    page.click('[data-restore]')
    page.fill('#bkText', '{"not": "a backup"}')
    page.click('[data-shok]')
    page.wait_for_timeout(300)
    check('tax-0' in stored(page).get('done', {}), 'backup: a bad backup changed the progress')
    ctx.close()


def check_hostile_state(browser, lang, check):
    """A backup made to attack (markup where a number belongs) runs nothing; a damaged one breaks no page."""
    ctx = browser.new_context(viewport={'width': 360, 'height': 780})
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    seed(page, profile(lang))
    x = '<img src=x onerror="window.__xss=1">'
    data = {**profile(lang), 'age': x, 'xp': x, 'streak': x, 'done': {'tax-0': x}, 'hm': 99, 'bud': {}, 'rg': {'2024': x},
            'ut': {'tax': {'best': x, 'tries': x}}, 'cls': {'mode': None, 'st': {'code': x, 'nick': x}}}
    page.evaluate("() => { location.hash = 'profile' }")
    page.wait_for_selector('[data-restore]')
    page.click('[data-restore]')
    page.fill('#bkText', json.dumps({'app': 'neto', 'v': 2, 'data': data}))
    page.click('[data-shok]')
    page.wait_for_function("() => !document.querySelector('.sheetbg')")
    for h in ('', '#learn', '#path', '#profile', '#cat-home', '#topic-tax', '#tool-budget', '#tool-rguide', '#cls-admin'):
        page.evaluate('h => { location.hash = h }', h)
        page.wait_for_timeout(250)
        bad = page.evaluate("!!window.__xss || !!document.querySelector('#app img[src=x], #app .crash')")
        check(not bad, f'hostile backup: markup ran or the page broke on {h or "home"}')
    check(not errors, f'hostile backup: JS errors {errors[:3]}')
    ctx.close()


def check_crash(browser, lang, check):
    """A page that fails to draw shows the error screen with a way out; a failed start shows a message."""
    ctx = browser.new_context(viewport={'width': 360, 'height': 780})
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    seed(page, profile(lang))
    # break one thing the budget page needs, then open it
    page.evaluate("""() => { const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
      Object.defineProperty(Element.prototype, 'innerHTML', { ...d, set(v) {
        if (this.id === 'app' && location.hash === '#tool-budget' && !/crash/.test(v)) throw new Error('test crash');
        d.set.call(this, v); } }); }""")
    page.wait_for_selector('#splash', state='detached')
    page.evaluate("() => { location.hash = 'tool-budget' }")
    page.wait_for_timeout(500)
    check(page.query_selector('#app .crash h1') is not None, 'crash: no error screen')
    check(page.query_selector('#app [data-backup]') is not None, 'crash: no backup button')
    check(any('test crash' in e for e in errors), 'crash: the error did not reach the console')
    page.screenshot(path=str(OUT / f'{lang}_crash.png'))
    page.click('[data-crashgo]')
    page.wait_for_timeout(500)
    check(page.query_selector('#app .ph') is not None, 'crash: the home button did not lead home')
    ctx.close()
    # the app script fails while starting: a message, not an endless splash
    ctx = browser.new_context(viewport={'width': 360, 'height': 780})
    ctx.add_init_script("performance.now = () => { throw new Error('test start') }")
    page = ctx.new_page()
    page.goto(URL)
    page.wait_for_timeout(400)
    check(page.is_visible('#fail') and not page.is_visible('#app') and not page.query_selector('#splash'), 'crash: a failed start shows no message')
    page.screenshot(path=str(OUT / f'{lang}_fail.png'))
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


def check_chat_prompt(browser, lang, check):
    """What the assistant is told: the official figures from RATES in the page's language, and today's date,
    so it knows which figures are current (no model is called)."""
    page = browser.new_page()
    page.add_init_script("""window.claude = { use: (n) => Promise.resolve(n !== 'sample' ? null
      : (msgs) => { window.__asked = msgs[0].content; return Promise.resolve({ text: 'ok' }); }) };""")
    seed(page, profile(lang))
    page.fill('#askIn', '106?')
    page.press('#askIn', 'Enter')
    page.wait_for_timeout(300)
    asked = page.evaluate("window.__asked || ''")
    il = page.evaluate("new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())")
    check(f' {il} (' in asked, f'chat: the assistant is not told the date {il}: {asked[-300:]!r}')
    check('{{' not in asked and '}}' not in asked and 'undefined' not in asked, f'chat: a figure was not filled in: {asked!r}')
    if lang != 'he':
        left = re.findall(r'[^.\n]*[\u05d0-\u05ea][^.\n]*', asked)
        check(not left, f'chat: Hebrew left in the instructions: {left!r}')
    page.close()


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
    check(kp.count() == 3 and '8,108.22' in kp.nth(0).inner_text(), 'slip terms: reported net missing')
    check(not any(ch.isdigit() for ch in kp.nth(1).inner_text()), 'slip terms: an unclear line should leave the rebuilt net unknown')
    check(page.locator('#slipAsk').count() == 1, 'slip terms: no question for payroll about the unclear line')
    page.select_option('[data-xl="0"] [data-xk="kind"]', 'ded')
    page.click('#slipGo')
    page.wait_for_timeout(300)
    check('8,058.22' in kp.nth(1).inner_text() and '50' in kp.nth(2).inner_text(), f'slip terms: deduction not counted: {kp.nth(1).inner_text()} / {kp.nth(2).inner_text()}')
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


def check_blocked_storage(browser, lang, check):
    """Storage that throws (as in a locked-down frame): a language switch and the class mode
    switch reload the page, and what was chosen must survive that reload."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844})
    ctx.add_init_script("""(() => { const thrower = { get() { throw new DOMException('blocked', 'SecurityError') } };
      try { Object.defineProperty(window, 'localStorage', thrower) } catch (e) {} })()""")
    page = ctx.new_page()
    page.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    page.goto(URL)
    page.wait_for_timeout(500)
    for _ in range(3):
        if page.query_selector('[data-obage]') and not page.query_selector('[data-obage][aria-pressed=true]'):
            page.click('[data-obage="30"]')
        for sel in ('[data-obst]', '[data-obnext]'):
            if page.query_selector(sel):
                page.click(sel)
        page.wait_for_timeout(300)
    if not check(not page.query_selector('#app .ob'), 'blocked storage: onboarding did not finish'):
        ctx.close()
        return
    target = 'en' if lang != 'en' else 'he'
    page.evaluate("() => { location.hash = 'profile' }")
    page.wait_for_timeout(400)
    page.click(f'[data-lang="{target}"]')
    page.wait_for_timeout(1200)
    got = page.evaluate('[document.documentElement.lang, !!document.querySelector("#app .ob")]')
    check(got == [target, False], f'blocked storage: language switch lost on reload: {got}')
    page.evaluate("() => { location.hash = 'profile' }")
    page.wait_for_timeout(400)
    page.click('[data-clsmode]')
    page.click('[data-shok]')
    page.wait_for_timeout(1200)
    check(page.query_selector('#app [data-clsdemo]') is not None, 'blocked storage: class mode switch lost on reload')
    ctx.close()


def check_slip_xray(page, check):
    """Payslip X-ray: lines read from a PDF (fed through the test hook) are grouped by kind; a row
    opens to its explanation and its lesson opens without points; an unknown row fills the
    dictionary search; the dictionary finds a line by its printed name; "clear" removes it all."""
    page.evaluate("() => { location.hash = 'tool-slip' }")
    page.wait_for_timeout(300)
    check(page.locator('#slipDict').count() == 1 and page.locator('#slipXr .xr').count() == 0, 'slip x-ray: dictionary missing or x-ray shown with no file')
    page.evaluate("""() => NETO.slipX([
      [{x: 500, s: 'שכר יסוד'}, {x: 400, s: '160'}, {x: 350, s: '9,000.00'}, {x: 300, s: 'מס הכנסה'}, {x: 200, s: '450.00'}],
      [{x: 500, s: 'דמי הבראה'}, {x: 300, s: '418.00'}],
      [{x: 500, s: 'פנסיה עובד'}, {x: 300, s: '540.00'}],
      [{x: 500, s: 'קרן חיסכון פרטית'}, {x: 300, s: '120.00'}],
      [{x: 500, s: 'מספר עובד'}, {x: 300, s: '12345'}],
      [{x: 500, s: 'נטו לתשלום'}, {x: 300, s: '8,428.00'}]])""")
    page.wait_for_timeout(200)
    rows = page.locator('#slipXr .xrs > .xr:not(.xrq)')
    check(rows.count() == 5, f'slip x-ray: expected 5 known rows, got {rows.count()}')
    check(page.locator('#slipXr .xrg').count() == 4, f'slip x-ray: expected 4 groups, got {page.locator("#slipXr .xrg").count()}')
    check(page.locator('#slipXr .xrq').count() == 1, 'slip x-ray: the unknown money line should be listed once (and the employee number not at all)')
    first = rows.first
    first.locator('summary').click()
    page.wait_for_timeout(150)
    check(first.locator('.xrb').is_visible(), 'slip x-ray: a row did not open')
    why = page.locator('#slipXr .xrb [data-why]:visible').first
    if why.count():
        before = stored(page).get('xp')
        why.click()
        page.wait_for_timeout(300)
        check(page.is_visible('#lesson'), 'slip x-ray: lesson button did not open the lesson')
        page.evaluate('NETO.back()')
        page.wait_for_timeout(300)
        check(stored(page).get('xp') == before, 'slip x-ray: opening a lesson from the x-ray must not add points')
        check(page.locator('#slipXr .xr').count() > 0, 'slip x-ray: rows lost after the lesson')
    else:
        check(False, 'slip x-ray: no lesson button in an open row')
    page.evaluate("() => { document.querySelector('#slipXr .xru').open = true }")
    page.click('#slipXr [data-xq]')
    page.wait_for_timeout(200)
    check(page.input_value('#slipDq') == 'קרן חיסכון פרטית', 'slip x-ray: "look up" did not fill the dictionary search')
    page.fill('#slipDq', 'דמי הבראה')
    page.wait_for_timeout(200)
    check(page.locator('#slipDr .xr').count() >= 1 and page.locator('#slipDr details[open] .xrb').is_visible(), 'slip x-ray: dictionary did not find recreation pay')
    page.fill('#slipDq', 'zzzz')
    page.wait_for_timeout(200)
    check(page.locator('#slipDr .xr').count() == 0 and page.locator('#slipDr .hint').count() == 1, 'slip x-ray: no "not found" hint')
    page.click('#slipClear')
    page.wait_for_timeout(200)
    check(page.locator('#slipXr .xr').count() == 0 and page.input_value('#slipDq') == '', 'slip x-ray: clear left the x-ray or the search on the page')


def tiny_pdf(pages=2):
    """a minimal valid PDF with a line of text on each page (for the payslip reader)"""
    objs = ['<< /Type /Catalog /Pages 2 0 R >>', None, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for i in range(pages):
        text = f'BT /F1 18 Tf 72 700 Td (Net pay {8000 + i}.00) Tj ET'
        objs.append(f'<< /Length {len(text)} >>\nstream\n{text}\nendstream')
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents {len(objs)} 0 R /Resources << /Font << /F1 3 0 R >> >> >>')
        kids.append(f'{len(objs)} 0 R')
    objs[1] = f'<< /Type /Pages /Kids [{" ".join(kids)}] /Count {pages} >>'
    out, offs = b'%PDF-1.4\n', []
    for n, o in enumerate(objs, 1):
        offs.append(len(out))
        out += f'{n} 0 obj\n{o}\nendobj\n'.encode()
    x = len(out)
    out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode()
    out += b''.join(f'{o:010d} 00000 n \n'.encode() for o in offs)
    out += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n'.encode()
    return out


def check_slip_pdf(page, check):
    """the payslip check reads a PDF with pdf.js from the app's own files (vendor/pdfjs/)"""
    page.evaluate("() => { location.hash = 'tool-slip' }")
    page.wait_for_timeout(300)
    page.set_input_files('#slipFile', files=[{'name': 'slip.pdf', 'mimeType': 'application/pdf', 'buffer': tiny_pdf(2)}])
    try:
        page.wait_for_selector('#slipPrev canvas', timeout=15000)
    except Exception:  # the reader did not load or could not read the file
        check(False, f'slip pdf: no page preview; message: {page.text_content("#slipMsg")}')
        return
    page.click('#slipClear')
    page.wait_for_timeout(200)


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


def axe_here(page, lang, check, name):
    """axe-core on the screen as it is now (class mode screens need their own state)"""
    if not AXE.exists():
        return
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_timeout(200)
    page.add_script_tag(content=AXE.read_text(encoding='utf-8'))
    res = page.evaluate("""() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
      .then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, t: v.nodes.slice(0, 3).map(n => n.target.join(' ')).join('; ') })))""")
    for v in res:
        print(f"{lang}: axe {v['impact']} {v['id']} {name}: {v['t']}")
        check(v['impact'] not in ('serious', 'critical'), f"axe {v['impact']}: {v['id']} on {name}")
    page.emulate_media(reduced_motion='no-preference')


def check_class(browser, lang, check):
    """class mode (src/js/class): settings switch, teacher demo and login, result codes, board, student, unit test"""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    seed(page, profile(lang))
    page.goto(URL + '#profile')
    page.wait_for_timeout(300)
    page.click('[data-clsmode]')
    page.click('[data-shok]')
    page.wait_for_timeout(800)
    check(stored(page).get('cls', {}).get('mode') == 'class', 'class: settings switch did not turn class mode on')
    check(page.query_selector('#app [data-clsdemo]') is not None, 'class: no role picker after the reload')
    check(page.evaluate("getComputedStyle(document.querySelector('.tabbar')).display") == 'none', 'class: tab bar still shows')
    page.screenshot(path=str(OUT / f'{lang}_class_pick.png'), full_page=True)
    axe_here(page, lang, check, 'class picker')
    # the terms open in class mode too, and lead back to the class screens
    page.click('#app a[href="#privacy"]')
    page.wait_for_timeout(200)
    page.click('#app a[href="#terms"]')
    page.wait_for_timeout(200)
    check(page.query_selector('#app a[href="#a11y"]') is not None, 'class: the terms link does not open the terms')
    page.click('#app .back')
    page.wait_for_timeout(200)
    # teacher login: a wrong password is refused, a test account gets in
    page.click('a[href="#cls-login"]')
    page.wait_for_timeout(200)
    check(page.query_selector('#app a[href="#cls-admin"]') is None, 'class: login screen links the staff-only account tool')
    # the account comes from the staff tool, as a real one would; it lives in this page load only
    page.evaluate("() => { location.hash = 'cls-admin' }")
    page.wait_for_timeout(200)
    check(len(page.input_value('#clsAP')) == 12, 'class: the account tool did not offer a strong password')
    page.fill('#clsAU', 'e2e.teacher')
    page.fill('#clsAP', 'e2e-pass-12345')
    page.click('#clsAdmin .big-btn')
    page.wait_for_timeout(1000)
    line = page.input_value('#clsALine')
    check('e2e.teacher' in line and 'e2e-pass' not in line, f'class: bad account line: {line!r}')
    page.screenshot(path=str(OUT / f'{lang}_class_admin.png'), full_page=True)
    axe_here(page, lang, check, 'account tool')
    page.evaluate('l => NETO.cls.addTeacher(JSON.parse(l))', line)
    page.evaluate("() => { location.hash = 'cls-login' }")
    page.wait_for_timeout(300)
    page.fill('#clsLU', 'e2e.teacher')
    page.fill('#clsLP', 'wrong-pass-123')
    page.click('#clsLogin .big-btn')
    page.wait_for_timeout(1500)
    check(stored(page).get('cls', {}).get('role') != 'teacher', 'class: wrong password let a teacher in')
    page.fill('#clsLP', 'e2e-pass-12345')
    page.click('#clsLogin .big-btn')
    page.wait_for_timeout(1500)
    check(stored(page).get('cls', {}).get('role') == 'teacher', 'class: teacher login failed with the right password')
    page.click('a[href="#cls-new"]')
    page.wait_for_timeout(200)
    page.fill('#clsNN', 'e2e')
    page.click('[data-clsu="money"]')
    page.click('[data-clsu="safe"]')
    page.click('#clsNew .big-btn')
    page.wait_for_timeout(300)
    cl = stored(page)['cls']['tc']['e2e.teacher'][0]
    check(cl['units'] == ['money', 'safe'], f"class: new class units {cl['units']}")
    code = page.evaluate("document.querySelector('#app .clscode').textContent.replace('-', '')")
    check(code == cl['code'], 'class: class page does not show the class code')
    rc = page.evaluate('([id]) => NETO.cls.resultCode(id, "safe", 5, 90)', [cl['id']])
    page.fill('#clsRN', 'Dana')
    page.fill('#clsRC', rc)
    page.click('#clsRes .big-btn')
    page.wait_for_timeout(300)
    res = stored(page)['cls']['tc']['e2e.teacher'][0]['res']
    check(res.get('Dana', {}).get('safe') == {'done': 5, 'score': 90}, f'class: result code not added: {res}')
    other = page.evaluate('([id]) => NETO.cls.resultCode(id + 1, "safe", 5, 90)', [cl['id']])
    page.fill('#clsRN', 'Omer')
    page.fill('#clsRC', other)
    page.click('#clsRes .big-btn')
    page.wait_for_timeout(200)
    check('Omer' not in stored(page)['cls']['tc']['e2e.teacher'][0]['res'], 'class: a code from another class was added')
    check(bool(page.evaluate("document.getElementById('clsRErr').textContent.trim()")), 'class: no error for a code from another class')
    # several codes pasted at once: good lines go in, a wrong line stays in the box with an error
    rc2 = page.evaluate('([id]) => NETO.cls.resultCode(id, "money", 4, 80)', [cl['id']])
    page.click('#app .clsbulk summary')
    page.fill('#clsRB', f'Maya {rc2.lower()}\nbad line XYZ')
    page.click('#clsResB .big-btn')
    page.wait_for_timeout(300)
    res = stored(page)['cls']['tc']['e2e.teacher'][0]['res']
    check(res.get('Maya', {}).get('money') == {'done': 4, 'score': 80}, f'class: pasted code not added: {res}')
    check(page.input_value('#clsRB').strip() == 'bad line XYZ', 'class: the wrong pasted line did not stay in the box')
    check(bool(page.evaluate("document.getElementById('clsRBErr').textContent.trim()")), 'class: no error for a wrong pasted line')
    check(page.query_selector('#app a[href="#cls-admin"]') is None, 'class: the staff-only account tool is linked')
    page.screenshot(path=str(OUT / f'{lang}_class_teacher.png'), full_page=True)
    axe_here(page, lang, check, 'class page')
    page.click('a[href="#cls-b0"]')
    page.wait_for_timeout(300)
    check(page.evaluate("document.querySelector('#app .bcode').textContent.replace('-', '')") == cl['code'], 'class: board without the class code')
    page.click('[data-clsreveal]')
    check(page.locator('#app .bqo li.ok').count() == 1, 'class: board question reveal shows no answer')
    page.screenshot(path=str(OUT / f'{lang}_class_board.png'), full_page=True)
    axe_here(page, lang, check, 'class board')
    # demo: a class with sample results, no new classes
    page.goto(URL)
    page.wait_for_timeout(200)
    page.click('[data-clslogout]')
    page.wait_for_timeout(200)
    page.click('[data-clsdemo]')
    page.wait_for_timeout(300)
    check(page.query_selector('#app a[href="#cls-new"]') is None, 'class: demo offers to open a class')
    page.click('a[href="#cls-c0"]')
    page.wait_for_timeout(300)
    check(page.locator('#app .clst tbody tr').count() == 5, 'class: demo class without its 5 sample students')
    # student: join with the code, open a lesson, take the unit test, get a result code
    page.goto(URL)
    page.wait_for_timeout(200)
    page.click('[data-clslogout]')
    page.wait_for_timeout(200)
    page.click('a[href="#cls-join"]')
    page.wait_for_timeout(200)
    page.fill('#clsJC', 'AAAA-AAAA')
    page.fill('#clsJN', 'Ron')
    page.click('#clsJoin .big-btn')
    page.wait_for_timeout(200)
    check(stored(page).get('cls', {}).get('role') != 'student', 'class: a wrong class code was accepted')
    page.fill('#clsJC', code.lower())
    page.click('#clsJoin .big-btn')
    page.wait_for_timeout(300)
    st = stored(page)['cls'].get('st') or {}
    check(st.get('units') == ['money', 'safe'] and st.get('nick') == 'Ron', f'class: student join failed: {st}')
    page.screenshot(path=str(OUT / f'{lang}_class_student.png'), full_page=True)
    axe_here(page, lang, check, 'student home')
    page.click('a[href="#cls-u-safe"]')
    page.wait_for_timeout(300)
    first = page.evaluate("document.querySelector('#app [data-go]').dataset.go")
    page.click('#app [data-go]')
    page.wait_for_timeout(200)
    check(page.evaluate("!document.getElementById('lesson').hidden"), f'class: unit lesson {first} does not open')
    for _ in range(80):
        if page.query_selector('#lesson .done2'):
            break
        if page.query_selector('#lesson .opt:not([disabled])'):
            page.query_selector('#lesson .opt').click()
        page.click('#act')
        page.wait_for_timeout(15)
    page.click('#closeL')
    page.wait_for_timeout(300)
    check(first in (stored(page)['cls']['st'].get('done') or {}), 'class: finished lesson not counted for the class')
    page.click('[data-clstest="safe"]')
    page.wait_for_timeout(200)
    for _ in range(40):
        if page.query_selector('#lesson .done2'):
            break
        if page.query_selector('#lesson .opt:not([disabled])'):
            page.query_selector('#lesson .opt').click()
        page.click('#act')
        page.wait_for_timeout(15)
    check(page.query_selector('#lesson .clsres') is not None, 'class: unit test has no result screen')
    t = (stored(page)['cls']['st'].get('tests') or {}).get('safe') or {}
    check(t.get('tries') == 1 and len(t.get('prev') or []) == 10, f'class: unit test not recorded: {t}')
    page.screenshot(path=str(OUT / f'{lang}_class_test.png'), full_page=True)
    axe_here(page, lang, check, 'unit test result')
    rcode = page.evaluate("document.querySelector('#lesson .rcode b').textContent.replace('-', '')")
    back = page.evaluate('([c, id]) => { const r = NETO.cls.readClassCode(c); return r && r.id === id }', [code, cl['id']])
    check(back, 'class: class code does not read back')
    check(len(rcode) == 8, 'class: no result code after the test')
    page.click('#act')
    page.wait_for_timeout(300)
    # leave class mode: back to the normal app
    page.click('[data-clsexit]')
    page.click('[data-shok]')
    page.wait_for_timeout(800)
    check(not stored(page)['cls'].get('mode'), 'class: exit did not turn class mode off')
    check(page.query_selector('#app [data-clsdemo]') is None, 'class: still in class mode after exit')
    for e in errors[:5]:
        check(False, f'class: JS error: {e}')
    page.close()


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


def check_path_search(browser, lang, check):
    """The path (#path) has 8 stages and opens its next lesson; search finds a lesson by its name and by
    words inside lessons, in this language; lessons for another age leave the catalogue until "show all"."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844})
    page = ctx.new_page()
    seed(page, profile(lang))
    page.evaluate("() => { location.hash = 'path' }")
    page.wait_for_timeout(300)
    n = page.locator('#app .path .node').count()
    check(n == 8, f'path: {n} stages, expected 8')
    check(page.locator('#app .node.cur [data-pgo], #app .node.cur[data-pgo]').count() == 1, 'path: no current stage')
    page.screenshot(path=str(OUT / f'{lang}_path_fresh.png'), full_page=True)
    page.click('#app .node.cur')
    page.wait_for_timeout(300)
    check(page.is_visible('#lesson'), 'path: the current stage did not open a lesson')
    page.evaluate('NETO.back()')
    page.wait_for_timeout(200)
    # search by a lesson name, in this language
    page.evaluate("() => { location.hash = 'topic-tax' }")
    page.wait_for_timeout(300)
    name = page.locator('#app .node .nt2 b').first.inner_text().strip()
    page.evaluate("() => { location.hash = 'learn' }")
    page.wait_for_timeout(300)
    check(page.locator('#app .pathr').count() == 1, 'learn: no path row')
    page.fill('#lq', name)
    page.wait_for_timeout(200)
    titles = page.locator('#app .sres .sr1 b').all_inner_texts()
    check(any(t.strip() == name for t in titles[:5]), f'search: lesson {name!r} not in the first results: {titles[:5]}')
    # search inside lesson text: a form number that only lesson bodies mention
    page.fill('#lq', '106')
    page.wait_for_timeout(200)
    check(page.locator('#app .sres .sr1').count() > 0, 'search: nothing found for 106')
    check(page.locator('#app .sres .snip mark').count() > 0, 'search: no text snippet for a match inside a lesson')
    page.screenshot(path=str(OUT / f'{lang}_search.png'), full_page=True)
    page.fill('#lq', '')
    # age: teen-only topics leave the catalogue at 30, "show all" brings them back; at 15 they show
    page.evaluate("() => { location.hash = 'cat-teen' }")
    page.wait_for_timeout(300)
    check(page.locator('#app [data-href="topic-youth"]').count() == 0, 'age: a teen-only topic shows at age 30')
    if check(page.locator('#app [data-ageall]').count() == 1, 'age: no "show all" for hidden topics'):
        page.click('#app [data-ageall]')
        page.wait_for_timeout(300)
        check(page.locator('#app [data-href="topic-youth"]').count() == 1, 'age: "show all" did not show the teen topic')
    seed(page, {**profile(lang), 'age': 15, 'status': ['pupil']})
    page.evaluate("() => { location.hash = 'cat-teen' }")
    page.wait_for_timeout(300)
    check(page.locator('#app [data-href="topic-youth"]').count() == 1, 'age: a teen topic is missing at age 15')
    page.evaluate("() => { location.hash = 'path' }")
    page.wait_for_timeout(300)
    check(page.locator('#app .path .node').count() == 8, 'path: no 8 stages at age 15')
    page.screenshot(path=str(OUT / f'{lang}_path_15.png'), full_page=True)
    ctx.close()


LOCALES = {'he': 'he-IL', 'en': 'en-US', 'ar': 'ar-EG', 'ru': 'ru-RU', 'am': 'am-ET'}


def check_first_screen(browser, lang, check):
    """A new visitor gets the phone's language, can change it on the first screen, and keeps it after
    onboarding; a profile saved before languages existed stays Hebrew; "I have a class code" opens the
    student's join form."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, locale=LOCALES[lang])
    page = ctx.new_page()
    page.goto(URL)
    page.wait_for_timeout(500)
    check(page.evaluate('document.documentElement.lang') == lang, f'first screen: phone language {LOCALES[lang]} not used')
    check(page.locator('#app .oblang [data-lang]').count() == 5, 'first screen: no language row')
    check(page.locator(f'#app .oblang [data-lang="{lang}"][aria-checked=true]').count() == 1, 'first screen: current language not marked')
    page.screenshot(path=str(OUT / f'{lang}_first_screen.png'), full_page=True)
    axe_here(page, lang, check, 'first screen')
    target = 'ar' if lang == 'en' else 'en'
    page.click(f'#app .oblang [data-lang="{target}"]')
    page.wait_for_timeout(1200)
    got = page.evaluate('[document.documentElement.lang, !!document.querySelector("#app .ob")]')
    check(got == [target, True], f'first screen: language change lost or onboarding gone: {got}')
    for _ in range(3):
        page.click('[data-obnext]')
        page.wait_for_timeout(200)
    page.wait_for_timeout(500)
    check(stored(page).get('lang') == target, f'first screen: language not kept after onboarding: {stored(page).get("lang")}')
    # a profile saved without a language (older data) opens in Hebrew, whatever the phone says
    seed(page, {'ageSet': 1, 'age': 30})
    check(page.evaluate('document.documentElement.lang') == 'he', 'first screen: an old profile without a language left Hebrew')
    # class code button: straight to the student's join form in class mode
    page.evaluate('() => localStorage.clear()')
    page.goto(URL)
    page.wait_for_timeout(500)
    page.click('[data-clsjoin]')
    page.wait_for_timeout(1200)
    check(stored(page).get('cls', {}).get('mode') == 'class', 'first screen: class code button did not turn class mode on')
    check(page.query_selector('#app #clsJC') is not None, 'first screen: class code button did not open the join form')
    ctx.close()


def check_home_age(browser, lang, check):
    """Home: the tax-refund reminder sits under the next lesson and only for adults who work;
    a teen gets teen lines in "what changed"."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    seed(page, profile(lang))
    adult_news = page.locator('#app .news .kv').all_inner_texts()
    ban = page.query_selector('#app .rfban')
    if ban:
        after = page.evaluate("document.querySelector('#app .hero').compareDocumentPosition(document.querySelector('#app .rfban')) & 4")
        check(bool(after), 'home: the refund reminder is above the next lesson')
    seed(page, {**profile(lang), 'age': 16, 'status': ['pupil'], 'ints': []})
    check(page.query_selector('#app .rfban') is None, 'home: a 16-year-old sees the tax-refund reminder')
    teen_news = page.locator('#app .news .kv').all_inner_texts()
    check(len(teen_news) == 4 and teen_news != adult_news, f'home: teen "what changed" is not the teen list: {teen_news}')
    page.screenshot(path=str(OUT / f'{lang}_home_teen.png'), full_page=True)
    page.close()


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
        outside = []  # requests to any server: the app must make none (everything is bundled)
        page.on('request', lambda r: r.url.startswith(('http:', 'https:')) and outside.append(r.url))

        check_onboarding(browser, lang, check)
        check_ages(browser, lang, check)
        check_lesson_moves(browser, lang, check)
        seed(page, profile(lang))
        ids = check_lessons(page, check)
        if ids:
            check_persistence(page, ids[0], check)
        check_pages(page, lang, check)
        check_lesson_tool_link(page, check)
        check_fresh(page, check)
        check_fast_nav(page, check)
        check_language(page, lang, check)
        check_axe(page, lang, check)
        check_tool_answers(page, check)
        check_slip_terms(page, check)
        check_slip_xray(page, check)
        check_slip_pdf(page, check)
        check_chat_prompt(browser, lang, check)
        check_backup(browser, lang, check)
        check_hostile_state(browser, lang, check)
        check_crash(browser, lang, check)
        check_artifact_download(browser, lang, check)
        check_two_tabs(browser, lang, check)
        check_class(browser, lang, check)
        check_path_search(browser, lang, check)
        check_blocked_storage(browser, lang, check)
        check_teen_age(browser, lang, check)
        check_exam(browser, lang, check)
        check_first_screen(browser, lang, check)
        check_home_age(browser, lang, check)
        browser.close()

    for e in errors[:5]:
        check(False, f'JS error: {e}')
    for u in sorted(set(outside))[:5]:
        check(False, f'request to an outside server: {u}')
    print(f'{lang}: {len(ids)} lessons, {len(PAGES)} pages, {len(check.failures)} failures')
    for f in check.failures:
        print('  FAIL', f)
    if check.failures:
        sys.exit(1)


if __name__ == '__main__':
    run(sys.argv[1] if len(sys.argv) > 1 else 'he')
