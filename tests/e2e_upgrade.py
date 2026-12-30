"""The live version -> this one -> back to the live one -> this one, in one browser at one address: the user stays signed in
and keeps lessons, points and coins, also a lesson that was not sent when the site was replaced; a minor also keeps the budget
and the answers in tools, which are on the device only. Made-up users, local server.

usage: python tests/e2e_upgrade.py <dist-accounts of the live version>     both builds with the made-up project
"""
import functools
import http.server
import pathlib
import sys
import threading

import e2e_accounts as E
from e2e_checks.common import ROOT, Check
from e2e_checks.play import finish_round
from playwright.sync_api import sync_playwright

NEW, OLD = ROOT / 'dist-accounts', pathlib.Path(sys.argv[1]).resolve()
site = {'dir': OLD}


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        self.directory = str(site['dir'])
        return super().translate_path(path)

    def log_message(self, *args):
        pass

    def end_headers(self):
        for line in (site['dir'] / '_headers').read_text().splitlines()[1:]:
            self.send_header(*line.strip().split(': ', 1))
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


def replace_site(d, folder):
    d.page.goto('about:blank')
    site['dir'] = folder
    d.online = True
    d.open()
    d.synced()


def play(browser, server, check, minor=False):
    u = server.act('user', username='kid' if minor else 'dana', minor=minor)
    state = lambda: server.act('state', id=u['id'])['data']  # noqa: E731
    build = lambda: d.page.evaluate('() => BUILD')  # noqa: E731
    d = E.Device(browser, server, 'he', check)
    d.enter('kid' if minor else 'dana')
    one = d.lesson(0)
    d.synced()
    only = E.ONLY_HERE if minor else {}
    d.page.evaluate("""([id, only]) => { const k = 'neto-u-' + id;
      localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), ...only })) }""", [u['id'], only])
    d.open()
    d.synced()

    def same_person(when):
        got = d.page.evaluate("() => [JSON.parse(localStorage.getItem('neto-dev')).uid, JSON.parse(localStorage.getItem('neto-auth')).user.id]")
        check(got == [u['id']] * 2, f'{when}: another account')
        lost = [k for k, v in only.items() if d.state().get(k) != v]
        check(not lost, f'{when}: gone from the device: {lost}')
        check(not set(only) & set(state()), f"{when}: a minor's answers were sent")
    same_person('before')
    old = build()
    d.online = False
    two = d.lesson(1)  # not sent when the site is replaced
    d.page.wait_for_timeout(300)
    points = d.state()['xp']
    check(two not in state()['done'], 'the lesson was already sent: nothing is tested')
    replace_site(d, NEW)
    new = build()
    check(old != new, 'both folders hold the same build')
    check(not d.page.query_selector('#accIn'), 'upgrade: signed out')
    check(not d.page.query_selector('[data-accok]'), 'upgrade: terms asked again')
    check({one, two} <= set(state()['done']) and state()['xp'] == points, f"upgrade: {sorted(state()['done'])}, {state()['xp']} points of {points}")
    same_person('upgrade')
    d.open('#game-pairs')
    finish_round(d.page)
    d.synced()
    coins = state()['gm']
    check(len(coins['k']) == 4, 'upgrade: the game was not saved')
    replace_site(d, OLD)
    check(build() == old, 'rollback: not the live version')
    check(not d.page.query_selector('#accIn'), 'rollback: signed out')
    three = d.lesson(2)
    d.synced()
    same_person('rollback')
    check(state()['gm'] == coins and {one, two, three} <= set(state()['done']), 'rollback: progress or coins lost')
    replace_site(d, NEW)
    d.open('#game')
    d.synced()
    same_person('again')
    check(d.state()['gm'] == coins and {one, two, three} <= set(d.state()['done']), 'again: progress or coins lost')
    check(not d.outside, f'requests outside: {d.outside}')


def main():
    server = type('Server', (http.server.ThreadingHTTPServer,), {'request_queue_size': 128})(('127.0.0.1', 0), functools.partial(Handler))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    E.SITE = f'http://127.0.0.1:{server.server_port}/'
    check, accounts = Check(), E.Server()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            play(browser, accounts, check)
            site['dir'] = OLD
            play(browser, accounts, check, minor=True)
            browser.close()
    except Exception as e:
        check(False, f'{type(e).__name__}: {str(e)[:600]}')
    finally:
        accounts.proc.kill()
    for f in check.failures:
        print('FAIL', f)
    print('upgrade:', 'FAILED' if check.failures else 'ok')
    sys.exit(bool(check.failures))


if __name__ == '__main__':
    main()
