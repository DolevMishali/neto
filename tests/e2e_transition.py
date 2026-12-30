"""Two versions of the site at the same time, which is what every publish makes: one user on two devices of different versions,
without a connection, with answers that are lost on the way, signed out from afar, a reload into the new version, and a version
that the server no longer lets save. Made-up users, local server.

usage: python tests/e2e_transition.py <dist-accounts of the live version | none> <together | stopped | none> [part/parts | scenario ...]
  together  the live version goes on next to this one
  stopped   the new database no longer takes its saves (private.client.min_v)
  none      no live version to compare with
In the last two the place of the older version is taken by a copy of this one with another build stamp: the same must hold
between this version and the next.

Prints RESULT {"all": [...], "ran": [...], "failures": [[scenario, kind, text]]}; exit 1 on any failure. Any failure stops the
release (scripts/release-gate.mjs). Kinds: lesson, coins, points (the end result in the account), count (this version itself
counted wrong), device (data that is only on the device), account (signed out for good, terms asked again, something sent),
setup (the scenario did not happen as planned).
"""
import functools
import http.server
import json
import pathlib
import re
import shutil
import sys
import tempfile
import threading

import e2e_accounts as E
from e2e_checks.common import ROOT, serve
from e2e_checks.play import finish_round
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(ROOT / 'i18n'))
from build import headers_file  # noqa: E402

NEW, MODE = ROOT / 'dist-accounts', sys.argv[2]
LIVE = None if sys.argv[1] == 'none' else pathlib.Path(sys.argv[1]).resolve()
TMP = pathlib.Path(tempfile.mkdtemp(prefix='neto-two-'))
NUMBER = re.compile(r'\bconst CLIENT_V = (\d+);')


def number(folder):
    m = NUMBER.search((folder / 'app.js').read_text(encoding='utf-8'))
    return int(m[1]) if m else 0


def another(name, stamp, client=None):
    """This version as if it were built from another source: another build stamp, and for a later one a higher number."""
    to = TMP / name
    shutil.copytree(NEW, to, ignore=shutil.ignore_patterns('reels'))
    was = re.search(r"\bBUILD='([0-9a-f]{12})'", (to / 'index.html').read_text(encoding='utf-8'))[1]
    for f in [to / 'index.html', to / 'app.js', *(to / 'lang').glob('*.js')]:
        text = f.read_text(encoding='utf-8')
        assert was in text, f
        text = text.replace(was, stamp)
        if client and f.name == 'app.js':
            text, n = NUMBER.subn(f'const CLIENT_V = {client};', text)
            assert n == 1
        f.write_text(text, encoding='utf-8', newline='')
    (to / '_headers').write_text(headers_file((to / 'index.html').read_text(encoding='utf-8'), {'url': E.PROJECT}), encoding='utf-8')
    return to


LATER = 99
OLD = LIVE if MODE == 'together' else another('older', 'aaaaaaaaaaaa')
NEXT = another('later', 'bbbbbbbbbbbb', LATER)


def headers(folder):
    return [line.strip().split(': ', 1) for line in (folder / '_headers').read_text().splitlines()[1:]]


class Device(E.Device):
    """A device that opens the site of its own version, and notes each save in the order the server answered."""

    def __init__(self, run, site):
        super().__init__(run.browser, run.server, 'he', lambda ok, text: run.check(ok, 'setup', text))
        self.site, self.log = site, run.log

    def forward(self, route, server):
        if not self.online:
            return route.abort()
        try:
            answer = route.fetch(url=route.request.url.replace(E.PROJECT, server.url))
            if route.request.method == 'POST' and route.request.url.endswith('/save_state'):
                self.log.append((self, answer.json().get('ok'), self.deaf))
            return route.abort() if self.deaf else route.fulfill(response=answer)
        except Exception:  # the page went away meanwhile
            pass

    def open(self, hash_=''):
        E.SITE = self.site
        super().open(hash_)

    def back(self):
        self.online, self.deaf = True, False
        self.page.evaluate("() => dispatchEvent(new Event('online'))")
        self.synced()

    def fixed(self, i):
        """A lesson that always gives the same points: the order of the answers is held still while playing."""
        self.page.evaluate('() => { window.__r = Math.random; Math.random = () => 0.3 }')
        lesson = self.lesson(i)
        self.page.evaluate('() => { Math.random = window.__r }')
        return lesson


class Run:
    def __init__(self, browser, server, sites, swap, failures, name):
        self.browser, self.server, self.sites, self.swap, self.failures, self.name = browser, server, sites, swap, failures, name
        self.log, self.devices = [], []
        server.act('reset')

    def check(self, ok, kind, text):
        if not ok:
            self.failures.append([self.name, kind, text])

    def device(self, site):
        self.devices.append(Device(self, site))
        return self.devices[-1]

    def saved(self):
        return self.server.act('state', id=self.user['id'])['data']

    def pair(self):
        """An open tab of the older version and this version, signed in and equal, then both without a connection."""
        self.user = self.server.act('user', username='dana')
        old, new = self.device(self.sites[0]), self.device(self.sites[1])
        old.enter('dana')
        new.enter('dana', first=False)
        new.open('#game-pairs')
        finish_round(new.page)
        new.synced()
        old.open('#learn')
        old.synced()
        self.check(old.state()['xp'] == new.state()['xp'] == 6, 'setup', 'the two do not start equal')
        self.check(old.page.evaluate('() => BUILD') != new.page.evaluate('() => BUILD'), 'setup', 'both run the same build')
        old.online = new.online = False
        return old, new

    def end(self, new, lessons, points):
        for d in self.devices:
            d.page.wait_for_timeout(200)
        s = self.saved()
        self.check(set(lessons) <= set(s['done']), 'lesson', f"lost: {set(lessons) - set(s['done'])}")
        self.check(s['gm'] == new.state()['gm'] and len(s['gm']['k']) >= 4, 'coins', 'lost')
        self.check(s['xp'] == points, 'points', f"{s['xp']} instead of {points}")

    def order(self, first, other, ok):
        """The dropped answer said ok, then the other device saved, and the first one not yet."""
        i = next((i for i, x in enumerate(self.log) if x[2]), None)
        after = [] if i is None else self.log[i + 1:]
        good = i is not None and self.log[i][:2] == (first, ok) and any(x[0] is other and x[1] for x in after) and not any(x[0] is first and x[1] for x in after)
        self.check(good, 'setup', 'the saves did not come in the order of this scenario')

    def additions(self, equal, new_last):
        """Both learned without a connection and come back one after the other."""
        old, new = self.pair()
        lessons = [old.fixed(0), new.fixed(1)]
        if not equal:
            lessons.append(new.lesson(2))
            new.open('#game-sort')
            finish_round(new.page)
            new.page.wait_for_timeout(400)
        a, b = old.state()['xp'], new.state()['xp']
        self.check((a == b) == equal, 'setup', f'additions: {a} {b}')
        for d in (old, new) if new_last else (new, old):
            d.back()
        self.end(new, lessons, a + b - 6)

    def lost(self, by_new, equal):
        """A save arrived but its answer did not; the other device saves before this one tries again."""
        old, new = self.pair()
        one, other = (new, old) if by_new else (old, new)
        one.online = True
        one.open('#learn')
        one.synced()  # it holds the newest state, so its save is accepted
        one.deaf = True
        lessons = [one.fixed(0)]
        for _ in range(100):
            if self.saved().get('xp') == one.state()['xp']:
                break
            one.page.wait_for_timeout(100)
        else:
            self.check(False, 'setup', 'the save did not arrive')
        one.page.wait_for_timeout(300)
        arrived = one.state()['xp']
        one.online = False
        lessons += [one.fixed(2), other.fixed(1)]
        if not equal:
            lessons.append(other.fixed(3))
        self.check((other.state()['xp'] == arrived) == equal, 'setup', 'not the additions of this scenario')
        a, b = one.state()['xp'], other.state()['xp']
        other.back()
        self.order(one, other, True)
        between = self.saved()['xp']
        one.back()
        if by_new:
            self.check(self.saved()['xp'] == between + a - arrived, 'count', f"{between} + {a - arrived} became {self.saved()['xp']}")
        self.end(new, lessons, a + b - 6)

    def refused(self):
        """The server turned a save away, and that answer was lost."""
        old, new = self.pair()
        before = self.server.act('state', id=self.user['id'])
        new.online = new.deaf = True
        lessons = [new.lesson(0)]
        new.page.wait_for_timeout(5000)
        self.check(self.server.act('state', id=self.user['id']) == before, 'setup', 'the save was not refused')
        new.online = False
        lessons += [new.lesson(2), old.lesson(1)]
        a, b = new.state()['xp'], old.state()['xp']
        old.back()
        self.order(new, old, False)
        new.back()
        self.end(new, lessons, a + b - 6)

    def ended(self, minor, unsent):
        """The site was replaced, and an open tab of the older version is signed out from afar (the admin, a new password, or
        30 days since signing in): after signing in again everything is there."""
        self.user = self.server.act('user', username='kid', minor=minor)
        uid = self.user['id']
        self.swap['dir'] = OLD
        d = self.device(self.sites[2])
        d.enter('kid')
        lessons = [d.lesson(0)]
        d.synced()
        only = E.ONLY_HERE if minor else {}
        d.page.evaluate("""([id, only]) => { const k = 'neto-u-' + id;
          localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), ...only })) }""", [uid, only])
        d.open()
        d.synced()
        was = d.page.evaluate('() => BUILD')
        d.online = False
        if unsent:
            lessons.append(d.lesson(1))
        d.page.wait_for_timeout(400)
        kept, before = d.state(), self.saved()
        self.check((lessons[-1] not in before['done']) == unsent, 'setup', 'what was sent is not as planned')
        self.swap['dir'] = NEW
        self.server.act('signout', id=uid)
        d.online = True
        d.page.evaluate("() => { const n = Date.now; Date.now = () => n() + 400000; dispatchEvent(new Event('online')) }")
        d.page.wait_for_selector('#accIn', timeout=20000)
        d.page.wait_for_function(E.READY)
        d.page.reload()  # closed and opened again before signing in
        d.page.wait_for_function(E.READY)
        self.check(d.page.evaluate('() => BUILD') != was, 'setup', 'still the old build')
        self.check(self.saved() == before, 'account', 'the server changed while signed out')
        d.login('kid')
        d.page.wait_for_function("() => window.NETO && !document.getElementById('splash') && !document.getElementById('accIn')")
        d.synced()
        self.check(not d.page.query_selector('[data-accok]'), 'account', 'terms asked again')
        now, sent = d.state(), self.saved()
        self.check(set(lessons) <= set(sent['done']), 'lesson', 'lost after signing in again')
        self.check(now['xp'] == sent['xp'] == kept['xp'], 'points', f"{sent['xp']} instead of {kept['xp']}")
        lost = [k for k, v in only.items() if now.get(k) != v]
        self.check(not lost, 'device', f'gone: {lost}')
        self.check(not set(only) & set(sent), 'account', 'what is only for the device was sent')


    def reload(self, first, then, lost, more=False, minor=False):
        """One device, no other: it learned, and loads the site again, now with version `then`. lost: the server has the last
        lesson but its answer never came; otherwise the lesson was never sent. more: one more lesson that was never sent."""
        self.user = self.server.act('user', username='kid', minor=minor)
        only = E.ONLY_HERE if minor else {}
        self.swap['dir'] = first
        d = self.device(self.sites[2])
        d.enter('kid')
        lessons = [d.fixed(0)]
        d.synced()
        d.page.evaluate("""([id, only]) => { const k = 'neto-u-' + id;
          localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), ...only })) }""", [self.user['id'], only])
        d.open('#learn')
        d.synced()
        build, start = d.page.evaluate('() => BUILD'), self.saved()
        self.check(start['xp'] == d.state()['xp'] == 10, 'setup', 'not equal at the start')
        d.online, d.deaf = lost, lost
        lessons.append(d.fixed(1))
        for _ in range(100 if lost else 5):
            if self.saved()['xp'] == d.state()['xp']:
                break
            d.page.wait_for_timeout(100)
        d.page.wait_for_timeout(300)
        d.online = False
        dropped = [x[1] for x in self.log if x[2]]
        self.check(dropped[:1] == ([True] if lost else []), 'setup', f'the answers that were dropped: {dropped}')
        self.check(self.saved()['xp'] == (20 if lost else 10) and (lessons[1] in self.saved()['done']) == lost, 'setup', 'what the server has is not as planned')
        if more:
            lessons.append(d.fixed(2))
            d.page.wait_for_timeout(400)
        want = 10 * len(lessons)
        self.check(d.state()['xp'] == want, 'setup', f"the device has {d.state()['xp']}, not {want}")
        self.swap['dir'] = then
        d.page.reload()
        d.page.wait_for_function(E.READY)
        self.check((d.page.evaluate('() => BUILD') == build) == (first == then), 'setup', 'not the build of this scenario')
        now = d.state()
        self.check(set(lessons) <= set(now['done']) and now['xp'] == want, 'device', f"after the reload, still offline: {now['xp']} instead of {want}")
        d.back()
        for when in ('after the first sync', 'after one more reload'):
            sent, now = self.saved(), d.state()
            print(f"     {self.name}, {when}: server {sent['xp']}, device {now['xp']}, right {want}", flush=True)
            self.check(not d.page.query_selector('#accIn') and not d.page.query_selector('[data-accok]'), 'account', f'{when}: signed out, or terms asked again')
            self.check(set(lessons) <= set(sent['done']) and set(lessons) <= set(now['done']), 'lesson', f'{when}: lost')
            self.check(sent['xp'] == want, 'points', f"{when}: server {sent['xp']} instead of {want}")
            self.check(now['xp'] == want, 'points', f"{when}: device {now['xp']} instead of {want}")
            lost_here = [k for k, v in only.items() if now.get(k) != v]
            self.check(not lost_here, 'device', f'{when}: gone: {lost_here}')
            self.check(not set(only) & set(sent), 'account', f'{when}: what is only for the device was sent')
            d.page.reload()
            d.page.wait_for_function(E.READY)
            d.synced()


    def stopped(self, first, then, high, lost=False, minor=False):
        """The server stops taking saves of `first`, which is open with work that was not sent. Nothing of it is taken, it keeps
        what it holds, and after the reload into `then` each thing counts once. The version of 27.12.2026 (no number) can't be
        joined rightly: it gets the account's copy, and learning goes on from there."""
        self.user = self.server.act('user', username='kid', minor=minor)
        uid, only, known = self.user['id'], E.ONLY_HERE if minor else {}, number(first) > 0
        row = lambda: self.server.act('state', id=uid)  # noqa: E731
        build = lambda: d.page.evaluate('() => BUILD')  # noqa: E731
        self.server.act('min', v=number(first))
        self.swap['dir'] = first
        d = self.device(self.sites[2])
        d.enter('kid')
        lessons = [d.fixed(0)]
        d.synced()
        d.page.evaluate("""([id, only]) => { const k = 'neto-u-' + id;
          localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), ...only })) }""", [uid, only])
        d.open('#learn')
        d.synced()
        was = build()
        if lost:
            d.deaf = True
            lessons.append(d.fixed(1))
            for _ in range(100):
                if row()['data']['xp'] == 20:
                    break
                d.page.wait_for_timeout(100)
            d.page.wait_for_timeout(300)
        d.online = False
        lessons.append(d.fixed(2))
        self.server.act('min', v=high)
        before = row()
        self.check(before['data']['xp'] == (20 if lost else 10) and lessons[-1] not in before['data']['done'], 'setup', 'what the server has is not as planned')
        d.back()
        d.page.wait_for_timeout(2600)  # another try of its own
        lessons.append(d.fixed(3))
        d.page.wait_for_timeout(2600)
        kept = 10 * len(lessons)
        self.check(row() == before, 'account', 'a save of the stopped version changed the account')
        self.check(build() == was and not d.page.query_selector('#accIn'), 'account', 'signed out, or reloaded with nothing new to load')
        # (the version of 27.12.2026 counts a save without an answer twice in its own copy, which is not used any more)
        self.check(set(lessons) <= set(d.state()['done']) and (d.state()['xp'] == kept or not known), 'device', f"while stopped: {d.state()['xp']} instead of {kept}")
        if known:
            d.page.evaluate("() => { location.hash = 'profile' }")
            d.page.wait_for_selector('#accSt')
            self.check('יש גרסה חדשה' in d.page.inner_text('#accSt') and d.page.query_selector('[data-accnew]') is not None, 'account', f"what the user is told: {d.page.inner_text('#accSt')}")
            d.page.click('[data-accout]')
            d.page.wait_for_selector('.sheet')
            self.check('רענון' in d.page.inner_text('.sheet [data-shok]'), 'device', 'signing out offers to delete')
            d.page.click('.sheet [data-shno]')
            d.page.wait_for_selector('.sheet', state='detached')
        # meanwhile another phone, already with the new version
        n = self.device(serve(then, headers(then)))
        n.enter('kid', first=False)
        theirs = n.fixed(4)
        n.synced()
        there = self.saved()['xp']
        self.check(there == before['data']['xp'] + 10, 'points', f'the other phone: {there}')
        self.swap['dir'] = then
        if known:  # by itself, once it asks again
            d.page.evaluate("() => { dispatchEvent(new Event('online')) }")
        else:
            d.page.reload()
        d.page.wait_for_function(f"() => typeof BUILD === 'string' && BUILD !== '{was}' && {E.READY[6:]}", timeout=20000)
        d.synced()
        want = {*lessons, theirs} if known else {*before['data']['done'], theirs}
        points = kept + 10 if known else there
        for when in ('after the reload', 'after one more lesson', 'after one more reload'):
            sent, now = self.saved(), d.state()
            print(f"     {self.name}, {when}: server {sent['xp']}, device {now['xp']}, right {points}", flush=True)
            self.check(not d.page.query_selector('#accIn') and not d.page.query_selector('[data-accok]'), 'account', f'{when}: signed out, or terms asked again')
            self.check(set(sent['done']) == want == set(now['done']), 'lesson', f"{when}: server {sorted(sent['done'])}, device {sorted(now['done'])}, right {sorted(want)}")
            self.check(sent['xp'] == now['xp'] == points, 'points', f"{when}: server {sent['xp']}, device {now['xp']} instead of {points}")
            self.check(not known or not [k for k, v in only.items() if now.get(k) != v], 'device', f'{when}: gone')
            self.check(not set(only) & set(sent), 'account', f'{when}: what is only for the device was sent')
            if when == 'after the reload':
                want = {*want, d.fixed(5)}
                points += 10
                d.synced()
            else:
                d.page.reload()
                d.page.wait_for_function(E.READY)
                d.synced()

    def other(self):
        """A record of the older version with an unsent lesson, and one save of another device with another lesson: both count."""
        self.user = self.server.act('user', username='dana')
        self.swap['dir'] = OLD
        d = self.device(self.sites[2])
        d.enter('dana')
        first = d.fixed(0)
        d.open('#learn')
        d.synced()
        was = self.saved()
        d.online = False
        mine = d.fixed(1)
        theirs = d.page.evaluate("() => NETO.lessons().filter((l) => l.endsWith('-0'))[3]")
        self.server.act('put', id=self.user['id'], data={**was, 'xp': was['xp'] + 10, 'done': {**was['done'], theirs: 90}})
        self.swap['dir'] = NEW
        d.page.reload()
        d.page.wait_for_function(E.READY)
        d.back()
        sent, now = self.saved(), d.state()
        self.check({first, mine, theirs} <= set(sent['done']) and {first, mine, theirs} <= set(now['done']), 'lesson', 'lost')
        self.check(sent['xp'] == now['xp'] == 30, 'points', f"server {sent['xp']}, device {now['xp']} instead of 30")


# in an order that gives parts of about the same length (every n-th)
SCENARIOS = {
    'refused-new': lambda r: r.refused(),
    'lost-new-df': lambda r: r.lost(True, False),
    'lost-new-eq': lambda r: r.lost(True, True),
    'lost-old-df': lambda r: r.lost(False, False),
    'lost-old-eq': lambda r: r.lost(False, True),
    'df-new': lambda r: r.additions(False, True),
    'df-old': lambda r: r.additions(False, False),
    'eq-new': lambda r: r.additions(True, True),
    'eq-old': lambda r: r.additions(True, False),
    'ended-minor-unsent': lambda r: r.ended(True, True),
    'ended-minor-sent': lambda r: r.ended(True, False),
    'ended-adult-unsent': lambda r: r.ended(False, True),
    'reload-lost': lambda r: r.reload(OLD, NEW, lost=True),
    'reload-lost-more': lambda r: r.reload(OLD, NEW, lost=True, more=True),
    'reload-lost-minor': lambda r: r.reload(OLD, NEW, lost=True, more=True, minor=True),
    # controls: the same steps where nothing was sent, and where this version itself lost the answer
    'reload-unsent-minor': lambda r: r.reload(OLD, NEW, lost=False, more=True, minor=True),
    'reload-other': lambda r: r.other(),
    'reload-lost-self': lambda r: r.reload(NEW, NEW, lost=True, more=True),
    # the next version stops this one
    'stop-next': lambda r: r.stopped(OLD, NEXT, LATER),
    'stop-next-lost': lambda r: r.stopped(OLD, NEXT, LATER, lost=True),
    'stop-next-minor': lambda r: r.stopped(OLD, NEXT, LATER, lost=True, minor=True),
}
if MODE == 'stopped':
    SCENARIOS |= {
        'stop-live': lambda r: r.stopped(LIVE, NEW, number(NEW)),
        'stop-live-lost': lambda r: r.stopped(LIVE, NEW, number(NEW), lost=True),
        'stop-live-minor': lambda r: r.stopped(LIVE, NEW, number(NEW), lost=True, minor=True),
    }


def main(args):
    names = list(SCENARIOS)
    if args and '/' in args[0]:
        part, parts = map(int, args[0].split('/'))
        names = names[part - 1::parts]
    elif args:
        names = args
    swap = {'dir': OLD}

    class Handler(http.server.SimpleHTTPRequestHandler):  # one address whose files are replaced
        def translate_path(self, path):
            self.directory = str(swap['dir'])
            return super().translate_path(path)

        def log_message(self, *a):
            pass

        def end_headers(self):
            for h in headers(swap['dir']):
                self.send_header(*h)
            self.send_header('Cache-Control', 'no-cache')
            super().end_headers()

    one = type('Server', (http.server.ThreadingHTTPServer,), {'request_queue_size': 128})(('127.0.0.1', 0), functools.partial(Handler))
    threading.Thread(target=one.serve_forever, daemon=True).start()
    sites = (serve(OLD, headers(OLD)), serve(NEW, headers(NEW)), f'http://127.0.0.1:{one.server_port}/')
    failures, server = [], E.Server()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for name in names:
                run = Run(browser, server, sites, swap, failures, name)
                try:
                    SCENARIOS[name](run)
                except Exception as e:
                    run.check(False, 'setup', f'{type(e).__name__}: {str(e)[:400]}')
                for d in run.devices:
                    d.ctx.close()
                bad = [f'{k}: {t}' for n, k, t in failures if n == name]
                print('FAIL' if bad else 'ok  ', name, '; '.join(bad), flush=True)
            browser.close()
    finally:
        server.proc.kill()
        shutil.rmtree(TMP, ignore_errors=True)
    print('RESULT', json.dumps({'all': list(SCENARIOS), 'ran': names, 'failures': failures}))
    sys.exit(bool(failures))


if __name__ == '__main__':
    main(sys.argv[3:])
