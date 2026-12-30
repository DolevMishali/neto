"""Browser checks for the version with accounts (dist-accounts/), against tests/db/server.mjs.

usage: python tests/e2e_accounts.py [he|en|ar|ru|am] [name ...]     screenshots -> tests/out/

Build it first with a made-up project; its address is routed to the local server, and nothing goes outside:
    NETO_SUPABASE_URL=https://neto-test.supabase.co NETO_SUPABASE_KEY=sb_publishable_test npm run build:accounts
"""
import json
import re
import secrets
import subprocess
import sys
import urllib.request

from e2e_checks.common import AXE, LOCALES, OUT, ROOT, Check, axe_here, play_lesson, serve
from e2e_checks.play import finish_round
from e2e_checks.tools import check_slip_pdf
from playwright.sync_api import sync_playwright

PROJECT = 'https://neto-test.supabase.co'
# served with the headers it will have on Cloudflare, so a rule that blocks something fails here
HEADERS = [line.strip().split(': ', 1) for line in (ROOT / 'dist-accounts/_headers').read_text().splitlines()[1:]]
SITE = serve(ROOT / 'dist-accounts', HEADERS)
READY = "() => window.NETO && !document.getElementById('splash')"
PASSWORD = secrets.token_hex(4)  # of the made-up users, another one each run
BUD = {'inc': '9000', 'v': {}}


class Server:
    def __init__(self):
        self.proc = subprocess.Popen(['node', str(ROOT / 'tests/db/server.mjs')], stdout=subprocess.PIPE, text=True)
        self.url = f'http://127.0.0.1:{self.proc.stdout.readline().strip()}'

    def act(self, what, **body):
        if what == 'user':
            body.setdefault('password', PASSWORD)
        req = urllib.request.Request(f'{self.url}/test/{what}', json.dumps(body).encode(), {'content-type': 'application/json'})
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read())


class Device:
    """A browser of its own: another phone."""

    def __init__(self, browser, server, lang, check, view=(390, 844)):
        self.ctx = browser.new_context(viewport={'width': view[0], 'height': view[1]}, locale=LOCALES[lang], reduced_motion='reduce')
        self.online = True
        self.deaf = False  # requests arrive, answers do not
        self.outside = set()
        self.ctx.route(PROJECT + '/**', lambda r: self.forward(r, server))
        self.ctx.on('request', lambda r: None if r.url.startswith((SITE, PROJECT, 'data:', 'blob:')) else self.outside.add(r.url))
        self.ctx.set_default_timeout(10000)
        self.page = self.ctx.new_page()
        self.page.on('console', lambda m: check('Content Security Policy' not in m.text, f'blocked: {m.text[:300]}'))
        self.page.on('pageerror', lambda e: check(False, f'JS error: {e}'))

    def forward(self, route, server):
        if not self.online:
            return route.abort()
        try:
            answer = route.fetch(url=route.request.url.replace(PROJECT, server.url))
            if self.deaf:
                return route.abort()
            route.fulfill(response=answer)
        except Exception:  # the page went away meanwhile
            pass

    def open(self, hash_=''):
        self.page.goto('about:blank')
        self.page.goto(SITE + 'index.html' + hash_)
        self.page.wait_for_function(READY)

    def login(self, name, password=PASSWORD):
        self.page.fill('#accU', name)
        self.page.fill('#accP', password)
        self.page.click('#accIn .big-btn')

    def enter(self, name, password=PASSWORD, first=True):
        """Sign in, and on the first time accept the notice and skip the onboarding."""
        self.open()
        self.login(name, password)
        self.page.wait_for_function("() => window.NETO && !document.getElementById('splash') && !document.getElementById('accIn')")
        if first:
            self.page.click('[data-accok]')
            for _ in range(3):
                self.page.click('[data-obskip]')
        self.synced()

    def synced(self):
        self.page.wait_for_function('() => window.NETO && NETO.idle()', timeout=15000)

    def state(self):
        return self.page.evaluate("""() => { const u = JSON.parse(localStorage.getItem('neto-dev')).uid;
          return JSON.parse(localStorage.getItem('neto-u-' + u)) }""")

    def lesson(self, i):
        """Play the first lesson of topic number i (it is never locked)."""
        id_ = self.page.evaluate("(i) => NETO.lessons().filter((l) => l.endsWith('-0'))[i]", i)
        if not play_lesson(self.page, id_):
            raise AssertionError(f'lesson {id_} did not play')
        return id_

    def keys(self):
        return self.page.evaluate('() => Object.keys(localStorage).sort()')


def check_login(new, server, lang, check):
    server.act('user', username='dana', name='Dana <b>')
    d = new()
    d.open('#tool-budget')
    p = d.page
    check(p.query_selector('#accIn') is not None, 'login: a screen of the app opened without signing in')
    check(not p.is_visible('#tabbar'), 'login: the tab bar shows before signing in')
    p.screenshot(path=str(OUT / f'{lang}_acc_login.png'), full_page=True)
    axe_here(p, lang, check, 'sign-in')
    p.click('#accIn .big-btn')
    check(bool(p.inner_text('#accErr').strip()), 'login: empty fields say nothing')
    p.fill('#accP', 'wrong')
    p.click('[data-accshow]')
    check(p.get_attribute('#accP', 'type') == 'text', 'login: the eye does not show the password')
    p.click('[data-accshow]')
    check(p.get_attribute('#accP', 'type') == 'password', 'login: the eye does not hide the password again')
    p.click('[data-acclang]')
    p.wait_for_selector('[data-setlang]')
    axe_here(p, lang, check, 'choosing a language')
    other = 'en' if lang != 'en' else 'he'
    p.evaluate('() => { window.__old = 1 }')
    p.click(f'[data-setlang={other}]')
    p.wait_for_function(f"() => !window.__old && document.documentElement.lang === '{other}' && {READY[6:]}")
    p.click('[data-acclang]')
    p.evaluate('() => { window.__old = 1 }')
    p.click(f'[data-setlang={lang}]')
    p.wait_for_function(f"() => !window.__old && document.documentElement.lang === '{lang}' && {READY[6:]}")
    d.login('dana', 'wrong')
    p.wait_for_function("() => document.querySelector('#accIn .big-btn').disabled === false")
    wrong = p.inner_text('#accErr')
    d.login('nobody', PASSWORD)
    p.wait_for_function("() => document.querySelector('#accIn .big-btn').disabled === false")
    check(wrong and wrong == p.inner_text('#accErr'), 'login: the message tells whether the user exists')
    d.login(' Dana ')
    p.wait_for_selector('[data-accok]')
    check(p.query_selector('.acc h1 b') is None, 'login: the name runs as markup')
    p.wait_for_function(READY)
    p.screenshot(path=str(OUT / f'{lang}_acc_notice.png'), full_page=True)
    axe_here(p, lang, check, 'first-time notice')
    p.click('[data-accok]')
    p.wait_for_selector('.ob')
    for _ in range(3):
        p.click('[data-obskip]')
    d.synced()
    d.open('#profile')
    d.synced()
    check(p.query_selector('[data-accout]') is not None, 'login: no account part in the profile')
    p.locator('#accH').scroll_into_view_if_needed()
    p.screenshot(path=str(OUT / f'{lang}_acc_profile.png'))
    axe_here(p, lang, check, 'profile with an account')
    check(not d.outside, f'login: requests outside: {d.outside}')


def check_keeps(new, server, lang, check):
    """Progress is on the server, comes back on another device, and nothing stays after signing out."""
    u = server.act('user', username='dana')
    a, b = new(), new()
    a.enter('dana')
    one = a.lesson(0)
    a.synced()
    check(one in server.act('state', id=u['id'])['data']['done'], 'keeps: the lesson did not reach the server')
    b.enter('dana', first=False)
    check(one in b.state()['done'], 'keeps: the lesson is not on the second device')
    # both go on, one of them without a connection
    a.online = False
    two = a.lesson(1)
    three = b.lesson(2)
    b.synced()
    a.page.wait_for_timeout(2500)
    check(two in a.state()['done'], 'keeps: no learning without a connection')
    a.online = True
    a.page.evaluate("() => dispatchEvent(new Event('online'))")
    a.synced()
    done = server.act('state', id=u['id'])['data']['done']
    check({one, two, three} <= set(done), f'keeps: a lesson was lost in the merge: {list(done)}')
    a.open('#profile')
    a.synced()
    a.page.click('[data-accout]')
    a.page.wait_for_selector('#accIn')
    check(a.keys() == ['neto-dev'], f'keeps: left on the device after signing out: {a.keys()}')


def check_two_users(new, server, lang, check):
    """Two users on one browser never see each other's data."""
    one, two = server.act('user', username='one'), server.act('user', username='two')
    d = new()
    d.enter('one')
    les = d.lesson(0)
    d.synced()
    other = d.ctx.new_page()  # a second tab, left open on the first user
    other.goto(SITE + 'index.html')
    other.wait_for_function(READY)
    d.open('#profile')
    d.synced()
    d.page.click('[data-accout]')
    d.page.wait_for_selector('#accIn')
    other.wait_for_selector('#accIn')
    d.enter('two')
    check(les not in d.state()['done'], 'two users: the second sees the progress of the first')
    d.lesson(1)
    d.synced()
    check(list(server.act('state', id=one['id'])['data']['done']) == [les], 'two users: the state of the first changed')
    check(les not in server.act('state', id=two['id'])['data']['done'], 'two users: data went to the wrong account')


def check_closed(new, server, lang, check):
    """Switching an account off, or signing it out, sends the user to the sign-in screen."""
    u = server.act('user', username='dana')
    d = new()
    d.enter('dana')
    server.act('active', id=u['id'], on=False)
    d.open()
    d.page.wait_for_selector('#accIn .big-btn')
    check(d.page.query_selector('.flagline') is not None, 'closed: no word on why the account closed')
    d.login('dana')
    d.page.wait_for_function("() => document.getElementById('accErr').textContent")
    check(d.page.query_selector('#accIn') is not None, 'closed: a switched-off account got in')
    server.act('active', id=u['id'], on=True)
    d.enter('dana', first=False)
    # signed out from afar while learning without a connection: the lesson is not lost
    d.online = False
    les = d.lesson(0)
    d.page.wait_for_timeout(2500)
    server.act('signout', id=u['id'])
    d.online = True
    d.page.evaluate("() => dispatchEvent(new Event('online'))")
    d.page.wait_for_selector('#accIn')
    d.enter('dana', first=False)
    check(les in server.act('state', id=u['id'])['data']['done'], 'closed: an unsent lesson was lost')


def check_device_only(new, server, lang, check):
    """The budget stays on the device, for everybody, and the page says so."""
    for name, minor in (('dana', False), ('kid', True)):
        u = server.act('user', username=name, minor=minor)
        d = new()
        d.enter(name)
        d.open('#tool-budget')
        d.synced()
        d.page.locator('#app input').first.fill('4321')
        d.page.wait_for_timeout(500)
        if not minor:
            d.page.locator('#app .hint').last.scroll_into_view_if_needed()
            d.page.screenshot(path=str(OUT / f'{lang}_acc_budget.png'))
        d.lesson(0)
        d.synced()
        check('4321' in json.dumps(d.state()), f'{name}: the budget is not on the device')
        sent = server.act('state', id=u['id'])['data']
        check('4321' not in json.dumps(sent) and sent['done'], f'{name}: the budget was sent: {sorted(sent)}')


def check_first_pilot(new, server, lang, check):
    """A browser that was signed in to the first pilot, on another project: the sign-in screen, and nothing of it goes on."""
    u = server.act('user', username='dana')
    d = new()
    d.open()
    d.page.evaluate("""() => { const id = '00000000-0000-4000-8000-000000000001';
      localStorage.setItem('neto-auth', JSON.stringify({ access_token: 'x.y.z', refresh_token: 'old', expires_at: 9999999999, user: { id } }));
      localStorage.setItem('neto-dev', JSON.stringify({ uid: id, lang: 'he' }));
      localStorage.setItem('neto-u-' + id, JSON.stringify({ v: 2, xp: 500, done: { old: 90 } }));
      localStorage.setItem('neto-m-' + id, JSON.stringify({ rev: 3, base: {}, me: { id, name: 'Old', terms: '2027-01-01', features: {} } })); }""")
    d.open()
    d.page.wait_for_selector('#accIn')
    d.page.wait_for_function(READY)
    d.enter('dana')
    d.lesson(0)
    d.synced()
    sent = server.act('state', id=u['id'])['data']
    check('old' not in sent['done'] and sent['xp'] < 100, f"first pilot: its progress went on: {sent['xp']}")


ONLY_HERE = {'bud': {'inc': '4321', 'v': {}}, 'rf': [True, False], 'rg': {'2024': {'e': 1, 'c': False, 'f': True, 'r': [], 'g': {}, 's': 2}},
             'ev': ['baby'], 'mq': ['job'], 'mt': {'x': '2026-12-20'}}


def check_minor_ended(new, server, lang, check, before=None):
    """A minor signed out from afar: the budget and every answer in tools, which are on this device only, are there after
    signing in again, with and without progress that was not sent. Signing out by choice leaves nothing on the device."""
    u = server.act('user', username='kid', minor=True)
    d = new()
    d.enter('kid')
    p = d.page
    one = d.lesson(0)
    d.synced()
    p.evaluate("""([id, only]) => { const k = 'neto-u-' + id;
      localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), ...only })) }""", [u['id'], ONLY_HERE])

    def there(when):
        now = d.state()
        lost = [k for k, v in ONLY_HERE.items() if now.get(k) != v]
        check(not lost, f'minor, signed out {when}: gone from the device: {lost}')
    d.open()
    d.synced()
    there('not yet')
    for unsent in (True, False):
        if before:
            before(d)
        d.online = False
        two = d.lesson(1) if unsent else None
        p.wait_for_timeout(400)
        kept = d.state()
        server.act('signout', id=u['id'])
        d.online = True
        p.evaluate("() => { const n = Date.now; Date.now = () => n() + 400000; dispatchEvent(new Event('online')) }")
        p.wait_for_selector('#accIn', timeout=20000)
        p.wait_for_function(READY)
        d.enter('kid', first=False)
        there('with an unsent lesson' if unsent else 'with everything sent')
        sent = server.act('state', id=u['id'])['data']
        check(d.state()['xp'] == sent['xp'] == kept['xp'] and {one, two or one} <= set(sent['done']), f"minor, signed out: progress: {sent['xp']} of {kept['xp']}")
        check(not set(ONLY_HERE) & set(sent), f'minor, signed out: sent to the server: {sorted(sent)}')
    d.open('#profile')
    d.synced()
    p.click('[data-accout]')
    p.click('.sheet [data-shno]')  # asked first, and "no" changes nothing
    p.wait_for_selector('.sheet', state='detached')
    there('by choice, but stayed')
    p.click('[data-accout]')
    p.click('.sheet [data-shok]')
    p.wait_for_selector('#accIn')
    check(d.keys() == ['neto-dev'], f'minor: left on the device after signing out by choice: {d.keys()}')


def check_ended_then_other(new, server, lang, check):
    """After a minor was signed out from afar, another user of the same device sees and sends nothing of theirs, and
    the minor finds everything again."""
    kid, sib = server.act('user', username='kid', minor=True), server.act('user', username='sib')
    d = new()
    d.enter('kid')
    p = d.page
    one = d.lesson(0)
    d.synced()
    p.evaluate("""([id, only]) => { const k = 'neto-u-' + id;
      localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), ...only })) }""", [kid['id'], ONLY_HERE])
    d.open()
    d.synced()
    d.online = False
    two = d.lesson(1)  # not sent when the session ends
    p.wait_for_timeout(400)
    points = d.state()['xp']
    server.act('signout', id=kid['id'])
    d.online = True
    p.evaluate("() => dispatchEvent(new Event('online'))")
    p.wait_for_selector('#accIn', timeout=20000)
    p.wait_for_function(READY)
    d.enter('sib')
    now = d.state()
    check(not now.get('done') and not now.get('xp') and not set(ONLY_HERE) & set(now), f'then other: the second user got data of the first: {sorted(now)}')
    d.open('#tool-budget')
    d.synced()
    seen = p.evaluate("() => [...document.querySelectorAll('#app input')].map((e) => e.value).join(' ')")
    check('4321' not in seen, 'then other: the budget of the first user is on the screen')
    three = d.lesson(2)
    d.synced()
    sent = server.act('state', id=sib['id'])['data']
    check(list(sent['done']) == [three] and '4321' not in json.dumps(sent), f'then other: the second account holds: {sorted(sent["done"])}')
    d.open('#profile')
    d.synced()
    p.click('[data-accout]')
    p.wait_for_selector('#accIn')
    p.wait_for_function(READY)
    d.enter('kid', first=False)
    now, sent = d.state(), server.act('state', id=kid['id'])['data']
    check(all(now.get(k) == v for k, v in ONLY_HERE.items()), 'then other: the first user lost what was only on the device')
    check(set(now['done']) == set(sent['done']) == {one, two} and now['xp'] == sent['xp'] == points, f"then other: progress of the first: {sorted(sent['done'])}, {sent['xp']} of {points}")
    check(not set(ONLY_HERE) & set(sent), 'then other: what stays on the device was sent')


def check_password(new, server, lang, check):
    server.act('user', username='dana')
    d = new()
    d.enter('dana')
    d.open('#profile')
    d.synced()
    d.page.click('[data-accpw]')
    d.page.fill('#accN', 'mine1')
    d.page.click('[data-shok]')
    d.page.wait_for_function("() => document.getElementById('toast').classList.contains('on')")
    d.page.wait_for_timeout(300)
    d.page.click('[data-accout]')
    d.page.wait_for_selector('#accIn')
    d.page.wait_for_function(READY)
    d.login('dana', PASSWORD)
    d.page.wait_for_function("() => document.getElementById('accErr').textContent")
    d.enter('dana', 'mine1', first=False)


def check_features(new, server, lang, check):
    """A feature the admin switched off has no way in, for that user only."""
    u = server.act('user', username='dana')
    for key in ('tool-slip', 'reels'):
        server.act('feature', id=u['id'], key=key, on=False)
    d = new()
    d.enter('dana')
    for route, sel in [('#tools', '[href="#tool-slip"]'), ('', '#tabbar [href="#reels"]'), ('#profile', '[data-clsmode]')]:
        d.open(route)
        d.synced()
        check(not d.page.locator(sel).first.is_visible(), f'features: a way into a feature that is off: {route} {sel}')
    d.open('#tools')
    d.synced()
    check(d.page.locator('[href="#tool-money"]').first.is_visible(), 'features: a feature that is on is hidden')
    d.page.screenshot(path=str(OUT / f'{lang}_acc_tools.png'))
    for route in ('#reels', '#learn', '#privacy', '#terms', '#tool-rights', '#tool-invest'):  # nothing on them is blocked
        d.open(route)
        d.synced()
    d.open('#tool-slip')
    d.synced()
    check(d.page.query_selector('#app .ph') is not None and d.page.query_selector('.priv') is None, 'features: the address opened a feature that is off')
    server.act('feature', id=u['id'], key='tool-slip', on=None)
    d.open('#tool-slip')
    d.synced()
    check(d.page.query_selector('.priv') is not None, 'features: switched back on, but does not open')
    check_slip_pdf(d.page, check)  # the PDF reader and its worker run under the page's security rules
    check(not d.outside, f'requests outside: {d.outside}')


def check_admin(new, server, lang, check):
    """The admin page: second factor, a user from creation to deletion, and what the user meets on the way."""
    if lang != 'he':
        return  # the page is in Hebrew only
    d = new(view=(360, 780))
    p = d.page
    shot = lambda name: p.screenshot(path=str(OUT / f'adm_{name}.png'), full_page=True)  # noqa: E731
    p.goto(SITE + 'admin.html')

    def sign_in(password='admin-password'):
        p.fill('#inE', 'admin@example.com')
        p.fill('#inP', password)
        p.click('#in .big-btn')
    sign_in('wrong')
    p.wait_for_function("() => document.querySelector('.err').textContent")
    shot('login')
    sign_in()
    p.wait_for_selector('.qr')
    shot('totp')
    p.fill('#inC', '000000')
    p.click('#code .big-btn')
    p.wait_for_function("() => document.querySelector('.err').textContent")
    p.fill('#inC', '123456')
    p.click('#code .big-btn')
    p.click('[data-many]')
    p.fill('#mU', 'dana, noam\nb@d\nDANA')
    check(p.input_value('#mP') == '', 'admin: a password is suggested for new users')
    p.fill('#mP', PASSWORD)
    p.click('#many .big-btn')
    p.wait_for_selector('#mR .err')
    check(p.input_value('#mU') == 'b@d', 'admin: only the failed names should stay in the box')
    shot('many')
    p.click('[data-tab=users]')
    p.click('[data-new]')
    p.fill('#uU', 'kid')
    check(p.input_value('#uP') == '', 'admin: a password is suggested for a new user')
    p.fill('#uP', PASSWORD)
    p.check('#uM')
    shot('new')
    p.click('#new .big-btn')
    p.wait_for_selector('.acts [data-new]')
    check(p.query_selector('[data-copy]') is None, 'admin: sign-in details offered for a minor without consent')
    p.click('[data-tab=users]')
    p.wait_for_selector('.usr')
    check(p.locator('.usr').count() == 3, 'admin: not all the users are listed')
    kid = p.locator('.usr', has_text='kid')
    kid.locator('.swb').click()
    p.wait_for_selector('#toast.on')
    check(kid.locator('.swb').get_attribute('aria-checked') == 'false', 'admin: a minor without consent was switched on')
    kid.locator('.who').click()
    p.fill('#uGn', 'Parent')
    p.click('#edit .big-btn')
    p.wait_for_function("() => document.getElementById('toast').textContent.includes('נשמר')")
    p.click('[data-tab=users]')
    kid.locator('.swb').click()
    p.wait_for_function("() => [...document.querySelectorAll('.swb')].every((b) => b.getAttribute('aria-checked') === 'true')")
    user = new()
    user.enter('dana')
    user.lesson(0)
    user.synced()
    p.click('[data-tab=features]')
    p.wait_for_selector('[data-feat=reels]')
    shot('features')
    p.click('[data-tab=users]')
    dana = p.locator('.usr', has_text='dana')
    dana.wait_for()
    shot('users')
    axe_page(p, check, 'users')
    dana.locator('.who').click()
    p.wait_for_selector('#edit')
    check(p.inner_text('.stats3 .num >> nth=0') == '1', 'admin: the lesson is not in the card')
    p.click('[data-feat=tool-slip]')
    p.wait_for_function("() => document.querySelector('[data-feat=tool-slip]').getAttribute('aria-checked') === 'false'")
    shot('user')
    axe_page(p, check, 'user card')
    user.open('#tools')
    user.synced()
    check(not user.page.locator('[href="#tool-slip"]').first.is_visible(), 'admin: the feature is still open to the user')
    check(p.input_value('#pP') == '', 'admin: a password is suggested in the user card')
    p.fill('#pP', 'fresh1')
    p.click('#pass .big-btn')
    p.wait_for_selector('#pass [data-copy]')
    user.open()
    user.page.wait_for_selector('#accIn')
    user.enter('dana', 'fresh1', first=False)
    p.click('[data-tab=users]')
    dana.locator('.swb').click()
    p.click('[data-undo]')
    p.wait_for_function("() => [...document.querySelectorAll('.swb')].every((b) => b.getAttribute('aria-checked') === 'true')")
    dana.locator('.who').click()
    p.fill('#dU', 'noam')
    p.click('#del .big-btn')
    p.wait_for_function("() => document.querySelector('#del .err').textContent")
    p.fill('#dU', 'dana')
    p.click('#del .big-btn')
    p.wait_for_selector('.usr')
    check(p.locator('.usr').count() == 2, 'admin: the user was not deleted')
    p.click('[data-tab=log]')
    p.wait_for_selector('.log li')
    shot('log')
    wide = p.evaluate('document.documentElement.scrollWidth > innerWidth')
    check(not wide, 'admin: the page scrolls sideways at 360px')
    # signing out from afar: the sessions are gone at once
    kid = server.act('user', username='kid2', minor=True)
    p.click('[data-tab=users]')
    p.locator('.usr', has_text='kid2').locator('.who').click()
    there = lambda: server.act('sessions', id=kid['id'])['n']  # noqa: E731
    new().enter('kid2')
    check(there() > 0, 'admin: no session to end')
    p.click('[data-kick]')
    p.wait_for_function("() => document.getElementById('toast').textContent.includes('נותק')")
    check(there() == 0, 'admin: the user was not signed out')
    # an ordinary user gets nothing here
    server.act('user', username='sly')
    q = new().page
    q.goto(SITE + 'admin.html')
    q.fill('#inE', 'sly@neto.invalid')
    q.fill('#inP', 'neto:' + PASSWORD)
    q.click('#in .big-btn')
    q.wait_for_selector('.qr')
    q.fill('#inC', '123456')
    q.click('#code .big-btn')
    q.wait_for_selector('#in .big-btn')
    check(q.query_selector('.usr') is None, 'admin: an ordinary user got in')


COINS = """() => { const u = JSON.parse(localStorage.getItem('neto-dev')).uid;
  return (JSON.parse(localStorage.getItem('neto-u-' + u)).gm || {}).k || {} }"""


def check_games(new, server, lang, check):
    """The short games: coins and points reach the account and the second device, and two devices never cost a star."""
    u = server.act('user', username='dana')
    a, b = new(), new()
    a.enter('dana')
    a.open('#game-pairs')
    finish_round(a.page)
    a.synced()
    saved = server.act('state', id=u['id'])['data']
    first = saved['gm']['k']
    check(len(first) == 4 and saved['xp'] == 6, f"games: the first round did not reach the account: {saved.get('gm')}, {saved['xp']}")
    b.enter('dana', first=False)
    check(b.page.evaluate(COINS) == first, 'games: the coins are not on the second device')
    # the first device plays on without a connection; meanwhile a coin became a star on another one
    a.online = False
    a.open('#game-sort')
    finish_round(a.page)
    a.page.wait_for_timeout(2500)
    mine = a.page.evaluate(COINS)
    check(len(mine) > len(first), 'games: no playing without a connection')
    star = sorted(first)[0]
    saved['gm']['k'][star], saved['gm']['kd'][star] = 2, '2027-01-02'
    saved['xp'] += 3
    server.act('put', id=u['id'], data=saved)
    a.online = True
    a.page.evaluate("() => dispatchEvent(new Event('online'))")
    a.synced()
    now = server.act('state', id=u['id'])['data']
    check(now['gm']['k'] == {**mine, star: 2} and now['gm']['kd'][star] == '2027-01-02', f"games: lost in the merge: {now['gm']}")
    check(now['xp'] == a.state()['xp'] == 12 and now['gm']['r'] == 2, f"games: points or rounds: {now['xp']}, {now['gm']['r']}")


def check_lost_answer(new, server, lang, check):
    """A save that reached the server while its answer was lost does not add its points again."""
    u = server.act('user', username='dana')
    d = new()
    d.enter('dana')
    d.deaf = True
    d.lesson(0)
    d.page.wait_for_timeout(2500)
    got = server.act('state', id=u['id'])['data']
    check(got['xp'] > 0 and got['xp'] == d.state()['xp'], f"lost answer: the save did not arrive: {got['xp']}")
    d.online = False
    d.deaf = False
    d.lesson(1)
    want = d.state()['xp']
    d.online = True
    d.page.evaluate("() => dispatchEvent(new Event('online'))")
    d.synced()
    now = server.act('state', id=u['id'])['data']['xp']
    check(now == want == d.state()['xp'] and now > got['xp'], f'lost answer: {now} points, and not {want}')


def check_lost_then_other(new, server, lang, check):
    """The answer of a save is lost, and another device saves on top of it before the first one is back."""
    u = server.act('user', username='dana')
    a, b = new(), new()
    a.enter('dana')
    a.deaf = True
    les = [a.lesson(0)]
    a.page.wait_for_timeout(2500)
    one = a.state()['xp']
    a.online = a.deaf = False
    b.enter('dana', first=False)
    les.append(b.lesson(1))
    b.synced()
    both = server.act('state', id=u['id'])['data']['xp']
    check(both > one > 0, f'lost, then another: {one}, {both}')
    les.append(a.lesson(2))
    mine = a.state()['xp'] - one
    a.online = True
    a.page.evaluate("() => dispatchEvent(new Event('online'))")
    a.synced()
    now = server.act('state', id=u['id'])['data']
    check(set(les) <= set(now['done']) and now['xp'] == both + mine == a.state()['xp'], f"lost, then another: {now['xp']} points, and not {both + mine}")
    check('sv' not in a.state() and 'sv' not in b.state(), 'lost, then another: the mark of a save is in the state')


def check_update(new, server, lang, check):
    """A tab of an older version moves to the new one by itself: not in a lesson, a game or a tool, once, losing nothing."""
    u = server.act('user', username='dana')
    d = new()
    d.enter('dana')
    p = d.page

    def newer(route):  # the site after a publish: asked by the page, it names another build
        if route.request.resource_type == 'document':
            return route.continue_()
        r = route.fetch()
        route.fulfill(response=r, body=re.sub(r"\bBUILD='\w+'", "BUILD='0123456789ab'", r.text()))
    mark = lambda: p.evaluate('() => { window.__old = 1 }')  # noqa: E731
    same = lambda: p.evaluate('() => window.__old === 1')  # noqa: E731
    mark()
    p.evaluate('() => NETO.update()')
    check(same(), 'update: a reload with no new version')
    d.ctx.route(SITE + 'index.html', newer)
    d.online = False
    les = d.lesson(0)
    for route in ('#tool-budget', '#game-pairs'):
        p.evaluate('(h) => { location.hash = h }', route)
        d.page.wait_for_timeout(300)
        mark()
        p.evaluate('() => NETO.update()')
        p.wait_for_timeout(300)
        check(same(), f'update: a reload in the middle of {route}')
    p.evaluate('(id) => { location.hash = ""; NETO.open(id) }', p.evaluate('() => NETO.lessons()[0]'))
    p.wait_for_timeout(300)
    check(same(), 'update: a reload in the middle of a lesson')
    p.evaluate('() => { NETO.back(); location.hash = "learn" }')
    p.wait_for_function(f'() => !window.__old && {READY[6:]}')
    check(les in d.state()['done'] and p.query_selector('#accIn') is None, 'update: the reload lost the lesson or the sign-in')
    mark()
    p.evaluate('() => NETO.update()')
    p.wait_for_timeout(300)
    check(same(), 'update: it reloads again and again')
    d.online = True
    p.evaluate("() => dispatchEvent(new Event('online'))")
    d.synced()
    check(les in server.act('state', id=u['id'])['data']['done'], 'update: the unsent lesson did not reach the server')
    check(not d.outside, f'update: requests outside: {d.outside}')


def check_games_midway(new, server, lang, check):
    """News from another device does not take away a round that is being played."""
    u = server.act('user', username='dana')
    d = new()
    d.enter('dana')
    d.open('#game-pairs')
    p = d.page
    finish_round(p)
    d.synced()
    p.click('[data-plmore]')
    for q in p.evaluate('NETO.play().moves'):
        p.click('#play ' + q)
    p.wait_for_function("() => document.querySelectorAll('#play .pt.gone').length === 2")  # they leave after a short animation
    d.synced()
    cards = lambda: p.evaluate("() => [...document.querySelectorAll('#play .pt')].map((e) => [e.textContent, e.classList.contains('gone')])")  # noqa: E731
    before = cards()
    data = server.act('state', id=u['id'])['data']
    data['done'] = {**data['done'], 'elsewhere-0': 80}
    server.act('put', id=u['id'], data=data)
    p.evaluate("() => { document.querySelector('[data-plmute]').click() }")  # a change to save, so the two copies meet
    p.wait_for_timeout(300)
    d.synced()
    check('elsewhere-0' in d.state()['done'], 'midway: the news did not arrive')
    check(len(before) > 2 and cards() == before, 'midway: the round was dealt again')
    finish_round(p)
    d.synced()
    check(server.act('state', id=u['id'])['data']['gm']['r'] == 2, 'midway: the round did not count')


def check_recovery(new, server, lang, check):
    """The admin's password recovery page: a link by mail, a new password, and the old one stops working."""
    if lang != 'he':
        return  # the page is in English only
    d = new()
    p = d.page

    def ask(email):
        p.goto('about:blank')
        p.goto(SITE + 'recovery.html')
        check(p.input_value('#email') == '', 'recovery: an address is written in the page')
        p.fill('#email', email)
        p.click('#request button')
        p.wait_for_function("() => !document.querySelector('#request button').disabled")
        return p.inner_text('#status')
    said = ask('nobody@example.com')
    check(server.act('mail') == {}, 'recovery: a message for an account that does not exist')
    check(ask('admin@example.com') == said, 'recovery: the page tells whether the account exists')
    p.goto('about:blank')
    p.goto(server.act('mail')['link'])
    p.wait_for_selector('#change:not([hidden])')
    check(not p.is_visible('#request'), 'recovery: both forms show')
    p.fill('#p', 'new-admin-password')
    p.click('#change button')
    p.wait_for_function("() => document.getElementById('status').textContent.startsWith('Password saved')")

    def sign_in(password):
        p.goto(SITE + 'admin.html')
        p.fill('#inE', 'admin@example.com')
        p.fill('#inP', password)
        p.click('#in .big-btn')
    sign_in('admin-password')
    p.wait_for_function("() => document.querySelector('.err').textContent")
    sign_in('new-admin-password')
    p.wait_for_selector('.qr')
    p.goto('about:blank')
    p.goto(SITE + 'recovery.html#error=access_denied&error_code=otp_expired')
    p.wait_for_selector('#request')
    check('expired' in p.inner_text('#status'), 'recovery: nothing said about an old link')
    check(not d.outside, f'recovery: requests outside: {d.outside}')


def axe_page(page, check, name):
    page.evaluate(AXE.read_text(encoding='utf-8') + ';0')
    for v in page.evaluate("() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }).then((r) => r.violations.map((v) => [v.impact, v.id, v.nodes[0].html.slice(0, 160)]))"):
        check(v[0] not in ('serious', 'critical'), f'admin, axe on {name}: {v}')


CHECKS = [check_admin, check_features, check_login, check_keeps, check_two_users, check_closed, check_device_only, check_first_pilot, check_minor_ended, check_ended_then_other, check_password, check_games, check_games_midway, check_lost_answer, check_lost_then_other, check_update, check_recovery]


def main(args):
    lang = args[0] if args and args[0] in LOCALES else 'he'
    only = [a for a in args if a not in LOCALES]
    OUT.mkdir(parents=True, exist_ok=True)
    check, server = Check(), Server()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for c in CHECKS:
                if only and not any(o in c.__name__ for o in only):
                    continue
                server.act('reset')
                devices = []

                def new(**kw):
                    devices.append(Device(browser, server, lang, check, **kw))  # noqa: B023
                    return devices[-1]  # noqa: B023
                try:
                    c(new, server, lang, check)
                except Exception as e:
                    check(False, f'{c.__name__}: {str(e)[:600]}')
                    if devices:
                        devices[0].page.screenshot(path=str(OUT / f'{lang}_acc_fail_{c.__name__}.png'))
                for d in devices:
                    d.ctx.close()
                print(c.__name__, 'done', flush=True)
            browser.close()
    finally:
        server.proc.kill()
    for f in check.failures:
        print('FAIL', f)
    print(f"{lang}: {'FAILED' if check.failures else 'ok'}")
    sys.exit(bool(check.failures))


if __name__ == '__main__':
    main(sys.argv[1:])
