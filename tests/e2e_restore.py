"""Restoring a backup in the accounts version: it never sends, deletes on the server, counts twice or replaces work that is
only on the device. A made-up minor, a local stand-in for the services, a browser of its own for each device.

usage: python tests/e2e_restore.py [case ...]     exit 1 on any failure
"""
import functools
import http.server
import json
import pathlib
import shutil
import sys
import tempfile
import threading

import e2e_accounts as E

sys.argv[1:] = ['none', 'none', *sys.argv[1:]]  # only its helpers are used here
import e2e_transition as T  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

SAVED = 'הכול שמור בחשבון'
TMP = pathlib.Path(tempfile.mkdtemp(prefix='neto-restore-'))


class Case(T.Run):
    loads = 0

    def ok(self, good, text):
        print(f"  {'ok  ' if good else 'FAIL'} {self.name}: {text}", flush=True)
        self.check(good, 'restore', text)

    def row(self):
        return self.server.act('state', id=self.user['id'])

    def device(self, site):
        d = super().device(site)
        load = d.open

        def count(hash_=''):
            self.loads += 1
            load(hash_)

        d.open = count
        return d

    def mark(self):
        """The row now; page loads are counted from here."""
        self.loads = 0
        return self.row()

    def same_row(self, server):
        """What is on the server that should not be there ('' = nothing). A device sends one ordinary save for each page load, with or without a restore: `opens` grows by one, with
        the mark of that save (`sv`). Exactly that is expected, and every other key is equal."""
        now = self.row()
        was, data = server['data'], now['data']
        wrong = [k for k in sorted(set(was) | set(data)) if k not in ('opens', 'sv') and was.get(k) != data.get(k)]
        if data['opens'] - was['opens'] != self.loads or now['rev'] - server['rev'] != self.loads:
            wrong.append(f"{self.loads} loads, opens {was['opens']}->{data['opens']}, rev {server['rev']}->{now['rev']}")
        return ', '.join(wrong)

    def kid(self):
        self.user = self.server.act('user', username='kid', minor=True)

    def phone(self, site, first=False):
        self.swap['dir'] = site
        d = self.device(self.sites[2])
        d.enter('kid', first=first)
        return d

    def put_local(self, d, data):
        d.page.evaluate("""([id, only]) => { const k = 'neto-u-' + id;
          localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), ...only })) }""", [self.user['id'], data])
        d.open('#learn')
        d.synced()

    def busy_phone(self):
        """The server has 20 points, the phone 30: the answer to the second lesson was lost, the third was never sent."""
        self.kid()
        d = self.phone(T.NEW, True)
        self.lessons = [d.fixed(0)]
        d.synced()
        self.put_local(d, E.ONLY_HERE)
        d.deaf = True
        self.lessons.append(d.fixed(1))
        for _ in range(100):
            if self.saved()['xp'] == 20:
                break
            d.page.wait_for_timeout(100)
        d.page.wait_for_timeout(300)
        d.online = False
        self.lessons.append(d.fixed(2))
        self.ok(self.saved()['xp'] == 20 and d.state()['xp'] == 30, 'start: server 20, device 30')
        return d

    def says(self, d):
        d.open('#profile')
        d.synced()
        return d.page.inner_text('#accSt')

    def export(self, d, name='b.json'):
        d.open('#profile')
        with d.page.expect_download() as got:
            d.page.click('[data-backup]')
        got.value.save_as(TMP / name)
        return TMP / name

    def quiet(self, d):
        """Nothing is on its way. (Without a connection the next try is always waiting.)"""
        if d.online:
            d.synced()
        else:
            d.page.wait_for_timeout(600)

    def restore(self, d, file):
        """Choose the file and agree to everything asked. Returns all that the user was told."""
        d.open('#profile')
        self.quiet(d)
        d.page.evaluate("() => { document.getElementById('toast').textContent = '' }")
        d.page.click('[data-restore]')
        told = [d.page.inner_text('.sheet')]
        d.page.wait_for_timeout(2500)  # the save of the page load is over
        self.quiet(d)
        before = self.row()
        d.page.set_input_files('#bkFile', str(file))
        d.page.wait_for_function("() => document.getElementById('bkText').value")
        d.page.click('.sheet [data-shok]')
        for _ in range(2):
            d.page.wait_for_selector('.sheet #bkFile', state='detached')
            d.page.wait_for_timeout(1200)
            if d.page.query_selector('.sheet'):
                told.append(d.page.inner_text('.sheet'))
                d.page.click('.sheet [data-shok]' if d.page.query_selector('.sheet [data-shok]') else '.sheet [data-shno]')
                d.page.wait_for_selector('.sheet', state='detached')
        told.append(d.page.inner_text('#toast'))
        d.page.wait_for_timeout(2800)  # a save goes out two seconds after a change
        self.quiet(d)
        self.ok(self.row() == before, f"the restore itself wrote nothing (rev {before['rev']}->{self.row()['rev']})")
        return ' | '.join(' '.join(t.split()) for t in told)

    def stays(self, d, server, local, what):
        """Now, after a reload, without a connection, and after it is back."""
        def look(when):
            now = d.state()
            wrong = self.same_row(server)
            self.ok(not wrong, f"{what}, {when}: server as expected, {self.saved()['xp']} points, rev {server['rev']}->{self.row()['rev']}, {self.loads} loads {wrong}")
            diff = sorted(k for k in set(now) | set(local) if k not in ('opens', 'lang', 'theme') and now.get(k) != local.get(k))
            self.ok(not diff, f'{what}, {when}: device as expected {diff or ""}')
        look('now')
        d.open('#learn')
        d.synced()
        look('after a reload')
        d.online = False
        d.open('#profile')
        d.page.wait_for_timeout(600)
        self.ok(SAVED not in d.page.inner_text('#accSt'), f'{what}, offline: does not say that all is saved')
        d.back()
        d.back()
        look('after the connection is back, twice')


def same_device(c):
    """A phone with unsent work makes a backup without a connection. Later all was sent and more was learned: the older backup
    must not take that away, nor count again."""
    d = c.busy_phone()
    file = c.export(d)
    server = c.row()
    told = c.restore(d, file)
    print('      told:', told)
    c.ok('שום דבר לא השתנה' in told and c.row() == server and d.state()['xp'] == 30, 'without a connection: refused, nothing changed')
    d.back()
    c.ok(c.saved()['xp'] == d.state()['xp'] == 30, 'connected again: 30, each lesson once')
    d.fixed(3)
    d.page.wait_for_timeout(2500)
    d.synced()
    more, server = d.state(), c.mark()
    c.ok(more['xp'] == server['data']['xp'] == 40, 'one more lesson: 40')
    told = c.restore(d, file)
    print('      told:', told)
    c.ok('שום דבר לא השתנה' in told and 'ההתקדמות שוחזרה' not in told, 'older backup: refused, and says so')
    c.stays(d, server, more, 'older backup')


def empty_browser(c):
    """A backup with unsent work in an empty browser, when another device saved a lesson that is not in it; then the first phone
    is back, and sends what it had."""
    d = c.busy_phone()
    file = c.export(d)
    s = c.saved()
    c.server.act('put', id=c.user['id'], data={**s, 'xp': 30, 'done': {**s['done'], 'made-up-0': 90}})
    server = c.mark()
    n = c.phone(T.NEW)
    c.ok(n.state()['xp'] == 30 and 'made-up-0' in n.state()['done'], 'empty browser: has what the account has')
    before = n.state()
    told = c.restore(n, file)
    print('      told:', told)
    c.ok('שום דבר לא השתנה' in told and 'ההתקדמות שוחזרה' not in told, 'refused, and says so')
    c.stays(n, server, before, 'backup with unsent work')
    d.back()
    s = c.saved()
    c.ok(s['xp'] == d.state()['xp'] == 40 and {*c.lessons, 'made-up-0'} == set(s['done']), f"the first phone sent its own: {s['xp']} of 40")


def clean(c):
    """Positive control: all was saved when the backup was made. The minor's own data comes back, and learning goes on being sent."""
    c.kid()
    d = c.phone(T.NEW, True)
    first = d.fixed(0)
    d.synced()
    c.put_local(d, E.ONLY_HERE)
    file = c.export(d)
    d.page.wait_for_timeout(2500)
    d.synced()
    server = c.mark()
    n = c.phone(T.NEW)
    c.ok(not set(E.ONLY_HERE) & set(n.state()), 'empty browser: without the budget')
    want = {**n.state(), **E.ONLY_HERE}
    print('      told:', c.restore(n, file))
    c.stays(n, server, want, 'clean backup')
    c.ok(SAVED in c.says(n), 'says that all is saved, and it is')
    second = n.fixed(1)
    n.synced()
    s = c.saved()
    c.ok(s['xp'] == n.state()['xp'] == 20 and {first, second} <= set(s['done']) and not set(E.ONLY_HERE) & set(s), f"a lesson after it is sent: server {s['xp']}, device {n.state()['xp']} of 20")
    # work that is only here is not replaced
    c.put_local(n, {'bud': {'inc': '777', 'v': {}}})
    n.page.wait_for_timeout(2500)
    n.synced()
    before, server = n.state(), c.mark()
    told = c.restore(n, file)
    print('      told:', told)
    c.ok('שום דבר לא השתנה' in told, 'another budget here: refused, and says so')
    c.stays(n, server, before, 'another budget here')


def copies(c):
    """This version, without any hold: a backup made before a lesson was sent, which the first phone sent later."""
    c.kid()
    d = c.phone(T.NEW, True)
    d.fixed(0)
    d.synced()
    d.online = False
    d.fixed(1)
    file = c.export(d)
    d.back()
    server = c.mark()
    c.ok(server['data']['xp'] == 20, 'the first phone sent it: 20')
    n = c.phone(T.NEW)
    told = c.restore(n, file)
    print('      told:', told)
    wrong = c.same_row(server)
    c.ok(not wrong, f"not counted twice: server {c.saved()['xp']} of 20, rev {server['rev']}->{c.row()['rev']}, {c.loads} loads {wrong}")
    c.ok('שום דבר לא השתנה' in told, 'refused, and says so')


def bad_files(c):
    """Files that say nothing, something wrong, or another account."""
    c.kid()
    d = c.phone(T.NEW, True)
    d.fixed(0)
    d.synced()
    good = json.loads(c.export(d).read_text(encoding='utf-8'))
    d.page.wait_for_timeout(2500)
    d.synced()
    server, local = c.mark(), d.state()
    data = {**good['data'], 'xp': 900, 'done': {'made-up-0': 90}}
    sync = good.get('sync', {'uid': c.user['id'], 'rev': server['rev'], 'base': server['data']})
    files = {
        'no account in the file': {**{k: v for k, v in good.items() if k != 'sync'}, 'data': data},
        'another account': {**good, 'data': data, 'sync': {**sync, 'uid': '00000000-0000-4000-8000-000000000000'}},
        'damaged account part': {**good, 'data': data, 'sync': {**sync, 'rev': 'x'}},
        'no base': {**good, 'data': data, 'sync': {**sync, 'base': None}},
        'a save that the account never had': {**good, 'data': data, 'sync': {**sync, 'rev': server['rev'] + 50}},
        'not a backup': {'hello': 1},
    }
    for name, content in files.items():
        file = TMP / 'bad.json'
        file.write_text(json.dumps(content), encoding='utf-8')
        told = c.restore(d, file)
        c.ok('שום דבר לא השתנה' in told and 'ההתקדמות שוחזרה' not in told, f'{name}: refused, and says so: {told[-150:]}')
        now = d.state()
        wrong = c.same_row(server)
        c.ok(not wrong and now['xp'] == local['xp'] and now['done'] == local['done'], f"{name}: nothing changed (server {c.saved()['xp']}, device {now['xp']}, was {local['xp']}) {wrong}")
    c.ok(SAVED in c.says(d), 'still an ordinary account')
    c.stays(d, server, local, 'after all of them')


CASES = {'same-device': same_device, 'empty-browser': empty_browser, 'clean': clean, 'copies': copies, 'bad-files': bad_files}


def main(names):
    swap = {'dir': T.NEW}

    class Handler(http.server.SimpleHTTPRequestHandler):
        def translate_path(self, path):
            self.directory = str(swap['dir'])
            return super().translate_path(path)

        def log_message(self, *a):
            pass

        def end_headers(self):
            for h in T.headers(swap['dir']):
                self.send_header(*h)
            self.send_header('Cache-Control', 'no-cache')
            super().end_headers()

    web = type('Server', (http.server.ThreadingHTTPServer,), {'request_queue_size': 128})(('127.0.0.1', 0), functools.partial(Handler))
    threading.Thread(target=web.serve_forever, daemon=True).start()
    failures, server = [], E.Server()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for name in names:
                c = Case(browser, server, (f'http://127.0.0.1:{web.server_port}/',) * 3, swap, failures, name)
                try:
                    CASES[name](c)
                except Exception as e:
                    c.ok(False, f'did not finish: {type(e).__name__}: {str(e)[:300]}')
                for d in c.devices:
                    d.ctx.close()
            browser.close()
    finally:
        server.proc.kill()
    print(f'{len(failures)} failed: {", ".join(names)}')
    shutil.rmtree(T.TMP, ignore_errors=True)
    shutil.rmtree(TMP, ignore_errors=True)
    sys.exit(bool(failures))


if __name__ == '__main__':
    main(sys.argv[3:] or list(CASES))
