"""Saved data and failures: backup, damaged data, errors, two tabs, blocked storage."""
import json
import pathlib

from .common import LOCALES, OUT, URL, on_onboarding, play_lesson, profile, reloaded, seed, settle, stored, to_onboarding


def check_reloads(browser, lang, check):
    """The saved state is there after every reload, also when the page is reloaded while a save is pending. Reading
    storage before the page's own code makes a loss, when there is one, common enough to be caught here."""
    ctx = browser.new_context()
    page = ctx.new_page()
    page.add_init_script("localStorage.getItem('shekel-v1')")
    seed(page, {**profile(lang), 'xp': 120})
    lost = []
    for i in range(40):
        page.reload()
        s = stored(page)
        if s.get('ageSet') != 1 or s.get('xp') != 120 or on_onboarding(page):
            lost.append(i)
    check(not lost, f'reloads: the saved state was missing after {len(lost)} of 40 reloads')
    ctx.close()


def check_backup(browser, lang, check):
    """Back up, reset, restore from the pasted backup: progress comes back."""
    ctx = browser.new_context(accept_downloads=True)
    page = ctx.new_page()
    ut = {'tax': {'best': 80, 'last': 80, 'tries': 1, 'prev': [], 'weak': [], 'pass': '2026-12-20'}}
    seed(page, {**profile(lang), 'done': {'tax-0': 1}, 'xp': 30, 'ut': ut, 'bud': {'inc': '9000', 'v': {}}, 'rw': {'r1': 1}})
    page.evaluate("() => { location.hash = 'profile' }")
    settle(page)
    with page.expect_download() as d:
        page.click('[data-backup]')
    text = pathlib.Path(d.value.path()).read_text(encoding='utf-8')
    page.click('[data-reset]')
    page.click('[data-shok]')
    settle(page)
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
    settle(page)
    s = stored(page)
    check('tax-0' in s.get('done', {}) and s.get('xp') == 30 and s.get('ut') == ut, 'backup: restore did not bring progress back')
    page.click('[data-restore]')
    page.fill('#bkText', '{"not": "a backup"}')
    page.click('[data-shok]')
    settle(page)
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
        settle(page)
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
    settle(page)
    check(page.query_selector('#app .crash h1') is not None, 'crash: no error screen')
    check(page.query_selector('#app [data-backup]') is not None, 'crash: no backup button')
    check(any('test crash' in e for e in errors), 'crash: the error did not reach the console')
    page.screenshot(path=str(OUT / f'{lang}_crash.png'))
    page.click('[data-crashgo]')
    settle(page)
    check(page.query_selector('#app .ph') is not None, 'crash: the home button did not lead home')
    ctx.close()
    # the app script fails while starting: a message, not an endless splash
    ctx = browser.new_context(viewport={'width': 360, 'height': 780})
    ctx.add_init_script("performance.now = () => { throw new Error('test start') }")
    page = ctx.new_page()
    page.goto(URL)
    page.wait_for_selector('#fail:not([hidden])')
    check(page.is_visible('#fail') and not page.is_visible('#app') and not page.query_selector('#splash'), 'crash: a failed start shows no message')
    page.screenshot(path=str(OUT / f'{lang}_fail.png'))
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
        settle(page)
        page.click('[data-backup]')
        settle(page)
        if granted:
            saved = page.evaluate('window.__saved || ""')
            check(saved.startswith('neto-backup-') and saved.endswith(tuple('0123456789')), f'artifact: backup not saved through the capability: {saved!r}')
        else:
            text = page.evaluate('navigator.clipboard.readText()')
            check('"app":"neto"' in text, 'artifact without downloads: backup was not copied instead')
        ctx.close()


def check_loading(browser, lang, check):
    """Only this language's texts are loaded; when a file does not load, or is from another build, a message with
    a retry button shows, and retrying works."""
    ctx = browser.new_context(viewport={'width': 360, 'height': 780})
    page = ctx.new_page()
    asked = []
    page.on('request', lambda r: asked.append(r.url))
    seed(page, profile(lang))
    asked.clear()
    page.reload()
    settle(page)
    langs = [u for u in asked if '/lang/' in u]
    check(len(langs) == 1 and f'/lang/{lang}.js' in langs[0], f'loading: {langs}')
    stale = {'content_type': 'text/javascript', 'body': "netoTexts('old', ['x'])"}
    for name, handler in {'missing': lambda r: r.abort(), 'stale': lambda r: r.fulfill(**stale)}.items():
        page.route('**/lang/*.js*', handler)
        page.reload()
        page.wait_for_selector('#fail:not([hidden])')
        check(not page.is_visible('#app .ph'), f'loading: the app shows with {name} texts')
        page.screenshot(path=str(OUT / f'{lang}_fail_{name}.png'))
        page.unroute('**/lang/*.js*')
        page.click('#failGo')
        page.wait_for_selector('#app .ph')
    ctx.close()


def check_two_tabs(browser, lang, check):
    """Tab B finishes a lesson; tab A, holding an older copy with a pending save, must not erase it."""
    ctx = browser.new_context()
    a, b = ctx.new_page(), ctx.new_page()
    seed(a, profile(lang))
    b.goto(URL)
    settle(b)
    lesson = b.evaluate('NETO.lessons()[0]')
    play_lesson(b, lesson)
    a.evaluate("() => { location.hash = 'cat-home' }")  # same document: tab A keeps its older copy of S
    settle(a)
    seg = a.query_selector('[data-hm]')  # a debounced save, still pending when the page unloads
    if not check(seg is not None, 'two tabs: housing page did not render in tab A'):
        ctx.close()
        return
    seg.click()
    a.reload()
    settle(a)
    check(lesson in stored(a).get('done', {}), 'two tabs: progress from the other tab was overwritten')
    ctx.close()


def check_blocked_storage(browser, lang, check):
    """Storage that throws (as in a locked-down frame): a language switch and the class mode
    switch reload the page, and what was chosen must survive that reload."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, locale=LOCALES[lang])
    ctx.add_init_script("""(() => { const thrower = { get() { throw new DOMException('blocked', 'SecurityError') } };
      try { Object.defineProperty(window, 'localStorage', thrower) } catch (e) {} })()""")
    page = ctx.new_page()
    page.goto(URL)
    settle(page)
    to_onboarding(page)
    for _ in range(3):
        if page.query_selector('[data-obage]') and not page.query_selector('[data-obage][aria-pressed=true]'):
            page.click('[data-obage="30"]')
        for sel in ('[data-obst]', '[data-obnext]'):
            if page.query_selector(sel):
                page.click(sel)
        settle(page)
    if not check(not page.query_selector('#app .ob'), 'blocked storage: onboarding did not finish'):
        ctx.close()
        return
    target = 'en' if lang != 'en' else 'he'
    page.evaluate("() => { location.hash = 'profile' }")
    settle(page)
    reloaded(page, lambda: page.click(f'[data-lang="{target}"]'))
    got = page.evaluate('[document.documentElement.lang, !!document.querySelector("#app .ob")]')
    check(got == [target, False], f'blocked storage: language switch lost on reload: {got}')
    page.evaluate("() => { location.hash = 'profile' }")
    settle(page)
    page.click('[data-clsmode]')
    reloaded(page, lambda: page.click('[data-shok]'))
    check(page.query_selector('#app [data-clsdemo]') is not None, 'blocked storage: class mode switch lost on reload')
    ctx.close()
