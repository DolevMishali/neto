"""QA walkthrough for a demo: screenshots of each demo screen at phone size, plus layout checks.

usage: python3 tests/qa_walk.py he|en|ar|ru|am [width]     -> tests/qa_out/<lang>/

Not a pass/fail test. It writes NN_name.jpg per screen and report.json with, per screen:
  overflow   elements that stick out of the screen sideways (page scrolls sideways)
  clipped    text cut off inside its box
  small      tap targets under 40px
  hebrew     Hebrew letters on screen in another language (samples)
  errors     JS errors and console errors
It also runs the language switch and class mode switch with storage blocked (as in some frames).
"""
import json
import os
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'dist' / 'index.html').as_uri()
KEY = 'shekel-v1'
CHROME = '/opt/pw-browsers/chromium'

AUDIT = r"""(lang) => {
  const W = innerWidth, out = { overflow: [], clipped: [], small: [], hebrew: [] };
  const name = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
  const txt = (e) => (e.innerText || e.value || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 50);
  const vis = (e) => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 };
  const scrollerX = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p !== document.body && p !== document.documentElement) return true } return false };
  out.docScrollX = document.documentElement.scrollWidth - W;
  const root = document.querySelector('#lesson:not([hidden])') || document.body;
  for (const e of root.querySelectorAll('*')) {
    if (!vis(e) || e.closest('svg') && e.tagName !== 'svg') continue;
    const r = e.getBoundingClientRect();
    if ((r.right > W + 1 || r.left < -1) && !scrollerX(e) && out.overflow.length < 8) out.overflow.push(`${name(e)} [${Math.round(r.left)}..${Math.round(r.right)}] ${txt(e)}`);
    const s = getComputedStyle(e);
    if (e.children.length === 0 && e.textContent.trim() && (e.scrollWidth > e.clientWidth + 2) && /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== 'ellipsis' && out.clipped.length < 8) out.clipped.push(`${name(e)} ${e.scrollWidth}>${e.clientWidth} ${txt(e)}`);
    if (e.matches('button, a[href], input, select, [role=button], [role=switch], [data-go], [data-href]') && (r.height < 40 || r.width < 40) && !e.closest('p, li > span, .prose') && out.small.length < 10) out.small.push(`${name(e)} ${Math.round(r.width)}x${Math.round(r.height)} ${txt(e)}`);
  }
  if (lang !== 'he') {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let t;
    while ((t = w.nextNode())) { if (t.parentElement.closest('[lang=he]') || !vis(t.parentElement)) continue; if (/[\u0590-\u05FF]{2,}/.test(t.data) && out.hebrew.length < 8) out.hebrew.push(t.data.trim().slice(0, 60)) }
  }
  out.dir = document.documentElement.dir; out.lang = document.documentElement.lang; out.hash = location.hash;
  return out;
}"""


class Walk:
    def __init__(self, browser, lang, width):
        self.lang, self.n, self.rep = lang, 0, []
        self.dir = ROOT / 'tests' / 'qa_out' / lang
        self.dir.mkdir(parents=True, exist_ok=True)
        self.ctx = browser.new_context(viewport={'width': width, 'height': 780}, device_scale_factor=1, is_mobile=True, has_touch=True)
        self.page = self.ctx.new_page()
        self.errs = []
        self.page.on('pageerror', lambda e: self.errs.append('pageerror: ' + str(e)[:200]))
        self.page.on('console', lambda m: m.type == 'error' and self.errs.append('console: ' + m.text[:200]))
        self.page.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        self.page.route('**/fonts.gstatic.com/**', lambda r: r.abort())

    def shot(self, name, full=False, note=''):
        self.n += 1
        p = self.page
        p.wait_for_timeout(350)
        try:
            a = p.evaluate(AUDIT, self.lang)
        except Exception as e:  # noqa: BLE001
            a = {'audit_error': str(e)[:200]}
        a['name'], a['note'], a['errors'] = f'{self.n:02d}_{name}', note, self.errs[:]
        self.errs.clear()
        self.rep.append(a)
        p.screenshot(path=str(self.dir / f'{self.n:02d}_{name}.jpg'), type='jpeg', quality=55, full_page=full)

    def seed(self, state):
        p = self.page
        p.goto(URL)
        p.evaluate('([k, v]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(v)) }', [KEY, state])
        p.reload()
        p.wait_for_timeout(500)

    def go(self, h):
        self.page.evaluate('h => { location.hash = h }', h)
        self.page.wait_for_timeout(400)

    def stored(self):
        return self.page.evaluate('k => JSON.parse(localStorage.getItem(k) || "{}")', KEY)

    def click(self, sel, wait=300):
        try:
            self.page.click(sel, timeout=3000)
        except Exception as e:  # noqa: BLE001
            self.rep.append({'name': f'click-failed {sel}', 'error': str(e)[:200]})
            return False
        self.page.wait_for_timeout(wait)
        return True

    def answer(self, pick=0, max_steps=80, stop_at=None):
        p = self.page
        for _ in range(max_steps):
            if p.query_selector('#lesson .done2'):
                return True
            if stop_at and stop_at():
                return True
            o = p.query_selector_all('#lesson .opt:not([disabled])')
            if o:
                o[min(pick, len(o) - 1)].click()
            if p.query_selector('#act') and p.is_enabled('#act'):
                p.click('#act')
            p.wait_for_timeout(20)
        return False


def profile(lang, age=30, status=None):
    return {'lang': lang, 'ageSet': 1, 'age': age, 'status': status or ['emp'], 'ints': [0, 4], 'opens': 3}


def walk_student(w):
    p, lang = w.page, w.lang
    # onboarding, fresh visitor
    p.goto(URL)
    p.evaluate('() => localStorage.clear()')
    p.evaluate('([k, l]) => localStorage.setItem(k, JSON.stringify({lang: l}))', [KEY, lang])
    p.reload()
    p.wait_for_timeout(500)
    w.shot('onboard_age')
    w.click('[data-obage]')
    w.shot('onboard_age_picked')
    w.click('[data-obnext]')
    w.shot('onboard_status')
    w.click('[data-obst]')
    w.click('[data-obnext]')
    w.shot('onboard_ints')
    w.click('[data-obnext]', 700)
    w.shot('home_after_onboarding', full=True)
    # a 15-year-old: path and home
    w.seed(profile(lang, 15, ['pupil']))
    w.shot('home_age15', full=True)
    w.go('path')
    w.shot('path_age15', full=True)
    w.seed(profile(lang))
    w.go('path')
    w.shot('path_age30', full=True)
    w.go('learn')
    w.shot('learn', full=True)
    w.page.fill('#lq', {'he': 'משכנתא', 'en': 'mortgage', 'ar': 'رهن', 'ru': 'ипотека', 'am': 'ብድር'}[lang])
    w.page.wait_for_timeout(300)
    w.shot('search_word', full=True)
    w.page.fill('#lq', '106')
    w.page.wait_for_timeout(300)
    w.shot('search_106')
    w.page.fill('#lq', 'zzzqqq')
    w.page.wait_for_timeout(300)
    w.shot('search_none')
    w.page.fill('#lq', '')
    w.go('cat-teen')
    w.shot('cat_teen_age30', full=True)
    # a lesson: first card, a question, feedback, finish
    w.go('topic-tax')
    w.shot('topic_tax', full=True)
    ids = p.evaluate('NETO.lessons()')
    tax = [i for i in ids if i.startswith('tax-')]
    p.evaluate('id => NETO.open(id)', tax[0])
    p.wait_for_timeout(300)
    w.shot('lesson_card')
    for _ in range(40):
        if p.query_selector('#lesson .opt:not([disabled])'):
            break
        p.click('#act')
        p.wait_for_timeout(30)
    w.shot('lesson_question')
    p.query_selector('#lesson .opt').click()
    p.wait_for_timeout(100)
    w.shot('lesson_option_picked')
    p.click('#act')
    w.shot('lesson_feedback')
    w.answer()
    w.shot('lesson_finish')
    p.click('#closeL')
    p.wait_for_timeout(300)
    # topic test: fail path (first options) and pass state
    by = {}
    for lid in ids:
        by.setdefault(lid.rsplit('-', 1)[0], []).append(lid)
    t = next(k for k, v in by.items() if len(v) >= 7)
    w.seed({**profile(lang), 'done': {lid: 100 for lid in by[t][:-1]}})
    w.go(f'topic-{t}')
    w.page.evaluate("document.querySelector('#utH')?.scrollIntoView()")
    w.shot('topic_test_locked')
    p.evaluate('id => NETO.open(id)', by[t][-1])
    p.wait_for_timeout(100)
    w.answer()
    w.shot('last_lesson_finish_offers_test')
    p.click('#act')
    p.wait_for_timeout(200)
    w.shot('topic_test_question')
    w.answer(pick=0)
    w.shot('topic_test_result_1', full=True)
    p.click('#act')
    p.wait_for_timeout(400)
    w.page.evaluate("document.querySelector('#utH')?.scrollIntoView()")
    w.shot('topic_after_test')
    st = w.stored()
    st.setdefault('ut', {}).setdefault(t, {}).update({'pass': '2026-12-17', 'best': 90})
    w.seed(st)
    w.go(f'topic-{t}')
    w.page.evaluate("document.querySelector('#utH')?.scrollIntoView()")
    w.shot('topic_test_passed')
    # profile and language switch through the picker
    w.go('profile')
    w.shot('profile', full=True)


def walk_language_switch(w, target):
    p = w.page
    w.seed(profile(w.lang))
    w.go('profile')
    ok = w.click(f'[data-lang="{target}"]', 900)
    got = p.evaluate('[document.documentElement.lang, document.documentElement.dir, (JSON.parse(localStorage.getItem("shekel-v1")||"{}")).lang]')
    w.shot(f'switched_to_{target}', note=f'after clicking {target}: lang/dir/stored = {got} (click ok={ok})')
    w.go('learn')
    w.shot(f'learn_in_{target}')


def walk_class(w):
    p = w.page
    w.seed(profile(w.lang))
    w.go('profile')
    p.evaluate("document.querySelector('[data-clsmode]')?.scrollIntoView()")
    w.shot('profile_class_switch')
    w.click('[data-clsmode]')
    w.shot('class_switch_sheet')
    w.click('[data-shok]', 1000)
    w.shot('class_pick')
    w.click('a[href="#cls-login"]')
    w.shot('teacher_login')
    if p.query_selector('a[href="#cls-admin"]'):
        w.click('a[href="#cls-admin"]')
        w.shot('teacher_account_tool')
        p.go_back()
        p.wait_for_timeout(300)
    w.go('')
    w.click('[data-clsdemo]', 500)
    w.shot('demo_teacher_home', full=True)
    w.click('a[href="#cls-c0"]', 500)
    w.shot('demo_class', full=True)
    code = p.evaluate("(document.querySelector('#app .clscode')||{}).textContent || ''")
    if p.query_selector('a[href="#cls-b0"]'):
        w.click('a[href="#cls-b0"]', 400)
        w.shot('demo_board')
        if w.click('[data-clsreveal]'):
            w.shot('demo_board_reveal')
    w.go('')
    w.click('[data-clslogout]')
    w.click('a[href="#cls-join"]')
    w.shot('student_join')
    p.fill('#clsJC', code or 'AAAA-AAAA')
    p.fill('#clsJN', 'Noa')
    w.click('#clsJoin .big-btn', 500)
    w.shot('student_home', full=True, note=f'joined with demo class code {code!r}')
    unit = p.evaluate("(document.querySelector('#app a[href^=\"#cls-u-\"]')||{}).getAttribute?.('href') || ''")
    if unit:
        w.go(unit.lstrip('#'))
        w.shot('student_unit', full=True)
        first = p.query_selector('#app [data-go]')
        if first:
            first.click()
            p.wait_for_timeout(300)
            w.shot('student_lesson')
            w.answer()
            p.click('#closeL')
            p.wait_for_timeout(300)
        tb = p.query_selector('[data-clstest]')
        if tb:
            tb.click()
            p.wait_for_timeout(200)
            w.shot('unit_test_question')
            w.answer(max_steps=40)
            w.shot('unit_test_result', full=True)


def walk_blocked_storage(browser, lang, width, rep):
    """storage throws (as in a locked-down frame): does a language switch or class mode switch survive the reload?"""
    ctx = browser.new_context(viewport={'width': width, 'height': 780})
    ctx.add_init_script("""(() => { const thrower = { get() { throw new DOMException('blocked', 'SecurityError') } };
      try { Object.defineProperty(window, 'localStorage', thrower) } catch (e) {} })()""")
    p = ctx.new_page()
    p.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    p.goto(URL)
    p.wait_for_timeout(500)
    res = {'name': 'blocked-storage', 'onboarding': p.evaluate("!!document.querySelector('#app .ob')")}
    for _ in range(3):
        if p.query_selector('[data-obage]') and not p.query_selector('[data-obage][aria-pressed=true]'):
            p.click('[data-obage]')
        if p.query_selector('[data-obst]'):
            p.click('[data-obst]')
        if p.query_selector('[data-obnext]'):
            p.click('[data-obnext]')
        p.wait_for_timeout(300)
    res['after_onboarding'] = not p.evaluate("!!document.querySelector('#app .ob')")
    p.evaluate("location.hash = 'profile'")
    p.wait_for_timeout(400)
    tgt = 'en' if lang == 'he' else 'he'
    try:
        p.click(f'[data-lang="{tgt}"]', timeout=3000)
        p.wait_for_timeout(1200)
    except Exception as e:  # noqa: BLE001
        res['lang_click_error'] = str(e)[:150]
    res['after_lang_switch'] = p.evaluate('[document.documentElement.lang, !!document.querySelector("#app .ob")]')
    p.evaluate("location.hash = 'profile'")
    p.wait_for_timeout(400)
    try:
        p.click('[data-clsmode]', timeout=3000)
        p.click('[data-shok]', timeout=3000)
        p.wait_for_timeout(1200)
    except Exception as e:  # noqa: BLE001
        res['cls_click_error'] = str(e)[:150]
    res['after_class_switch'] = {'picker': p.evaluate("!!document.querySelector('#app [data-clsdemo]')"), 'onboarding': p.evaluate("!!document.querySelector('#app .ob')")}
    out = ROOT / 'tests' / 'qa_out' / lang
    p.screenshot(path=str(out / 'zz_blocked_storage_after_class_switch.jpg'), type='jpeg', quality=55)
    rep.append(res)
    ctx.close()


def main(lang, width):
    with sync_playwright() as pw:
        opts = {'executable_path': CHROME} if os.path.exists(CHROME) else {}
        browser = pw.chromium.launch(**opts)
        w = Walk(browser, lang, width)
        for step in (walk_student, walk_class):
            try:
                step(w)
            except Exception as e:  # noqa: BLE001
                w.rep.append({'name': f'{step.__name__} crashed', 'error': str(e)[:300]})
        for tgt in (['en', 'ar'] if lang == 'he' else ['he']):
            try:
                walk_language_switch(w, tgt)
            except Exception as e:  # noqa: BLE001
                w.rep.append({'name': f'switch {tgt} crashed', 'error': str(e)[:300]})
        try:
            walk_blocked_storage(browser, lang, width, w.rep)
        except Exception as e:  # noqa: BLE001
            w.rep.append({'name': 'blocked storage crashed', 'error': str(e)[:300]})
        browser.close()
    (w.dir / 'report.json').write_text(json.dumps(w.rep, ensure_ascii=False, indent=1), encoding='utf-8')
    issues = [r for r in w.rep if r.get('overflow') or r.get('clipped') or r.get('hebrew') or r.get('errors') or r.get('error') or (r.get('docScrollX') or 0) > 1]
    print(f'{lang}: {len(w.rep)} screens, {len(issues)} with findings')
    for r in issues:
        print(' ', r['name'], {k: r[k] for k in ('docScrollX', 'overflow', 'clipped', 'hebrew', 'errors', 'error') if r.get(k)})
    for r in w.rep:
        if r.get('name') == 'blocked-storage':
            print('  blocked storage:', r)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'he', int(sys.argv[2]) if len(sys.argv) > 2 else 360)
