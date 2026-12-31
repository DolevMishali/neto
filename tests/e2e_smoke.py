"""The accounts version on a real Supabase: made-up users on two devices, and what the database must refuse. Runs on the test
site before every release (.github/workflows/preview.yml) and on a Supabase inside CI. Never on the live site: it makes users.

SITE                 address of the site (no / at the end); its config.js names the project
SUPABASE_SECRET_KEY  secret key of that project
--admin              also the admin page's steps, with a made-up admin: only on a project that is thrown away afterwards

Every user it makes has a random name and is deleted at the end. Addresses and keys are never printed.
"""
import base64
import contextlib
import hmac
import json
import os
import re
import secrets
import struct
import sys
import time
import urllib.error
import urllib.request

import e2e_accounts as E
from e2e_checks.common import ROOT, Check
from playwright.sync_api import sync_playwright

SITE, SECRET = os.environ['SITE'], os.environ['SUPABASE_SECRET_KEY']
TERMS = '2027-01-01'
ONLY = {'bud': {'inc': '4321', 'v': {}}, 'mq': ['job'], 'cls': {'x': 1}}


def fetch(url, method='GET', headers=None, body=None):
    # the default name of urllib is refused by some hosts
    req = urllib.request.Request(url, None if body is None else json.dumps(body).encode(), {'content-type': 'application/json', 'user-agent': 'neto-smoke', **(headers or {})}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            code, text = r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        code, text = e.code, e.read().decode(errors='replace')
    try:
        return code, json.loads(text)
    except ValueError:
        return code, text


def site_config():
    """The project the site talks to. Right after a publish some files of the new build can still be missing for a moment."""
    for left in range(12, -1, -1):
        found = re.search(r'const ACC = (\{.*\});', str(fetch(SITE + '/config.js')[1]))
        if found:
            return json.loads(found[1])
        time.sleep(5 if left else 0)
    sys.exit('The site has no config.js of this build')


CONF = site_config()
live = json.loads((ROOT / 'accounts.json').read_text(encoding='utf-8'))['production']['url']
if CONF['url'] == live:
    sys.exit('This is the live site: made-up users have no place there')


def api(path, method='POST', body=None, token=None, secret=False):
    key = SECRET if secret else CONF['key']
    headers = {'apikey': key}
    if token or key.startswith('eyJ'):  # new keys are not tokens
        headers['authorization'] = f'Bearer {token or key}'
    return fetch(CONF['url'] + path, method, headers, body)


def rpc(name, token, **args):
    return api(f'/rest/v1/rpc/{name}', body={f'p_{k}': v for k, v in args.items()}, token=token)


class People:
    def __init__(self):
        self.ids = []

    def add(self, name, **profile):
        """A sign-in and its profile, as the admin function makes them."""
        user = f'smoke-{name}-{secrets.token_hex(4)}'
        email = profile.pop('email', user + '@neto.invalid')
        code, got = api('/auth/v1/admin/users', body={'email': email, 'password': 'neto:' + E.PASSWORD, 'email_confirm': True}, secret=True)
        if code != 200:
            raise AssertionError(f'a sign-in was not made: {code} {got}')
        self.ids.append(got['id'])
        code, more = api('/rest/v1/profiles', body={'user_id': got['id'], 'name': name, **profile}, secret=True)
        if code != 201:
            raise AssertionError(f'a profile was not made: {code} {more}')
        return user, got['id'], email

    def leave(self):
        return [i for i in self.ids if api(f'/auth/v1/admin/users/{i}', 'DELETE', secret=True)[0] not in (200, 404)]


def sign_in(email):
    code, got = api('/auth/v1/token?grant_type=password', body={'email': email, 'password': 'neto:' + E.PASSWORD})
    if code != 200:
        raise AssertionError(f'no sign-in: {code} {got}')
    return got


def two_devices(browser, people, check):
    user, uid, email = people.add('dana')
    a, b = (E.Device(browser, None, 'he', check) for _ in range(2))
    a.enter(user)
    one = a.lesson(0)
    a.open('#tool-budget')
    a.page.locator('#app input').first.fill('4321')
    a.page.wait_for_timeout(500)
    a.synced()
    b.enter(user, first=False)
    check(one in b.state()['done'], 'the lesson is not on the second device')
    check('4321' not in json.dumps(b.state()), 'the budget reached the second device')
    a.online = False
    a.ctx.set_offline(True)
    two = a.lesson(1)
    three = b.lesson(2)
    b.synced()
    a.ctx.set_offline(False)
    a.page.evaluate("() => dispatchEvent(new Event('online'))")
    a.page.wait_for_timeout(500)
    a.synced()
    token = sign_in(email)['access_token']
    data = rpc('load_me', token)[1]['data']
    check({one, two, three} <= set(data['done']), f"a lesson was lost: {sorted(data['done'])}")
    check(data['xp'] == a.state()['xp'], f"points: the server has {data['xp']}, the device {a.state()['xp']}")
    check('4321' not in json.dumps(data) and 'bud' not in data, 'the budget was sent')
    # switched off: at once, with the same token, and on the open page
    api(f'/rest/v1/profiles?user_id=eq.{uid}', 'PATCH', {'active': False}, secret=True)
    check(rpc('load_me', token)[1] is None, 'an account that is off still opens')
    a.open()
    a.page.wait_for_selector('#accIn', timeout=20000)
    for d in (a, b):
        d.ctx.close()


def refusals(people, check):
    """What someone with a valid sign-in could try without the app."""
    _, uid, email = people.add('kid', minor=True, guardian_name='Parent', guardian_consent_at='2027-01-01T00:00:00Z', guardian_consent_version=TERMS)
    _, other, _ = people.add('other')
    t = sign_in(email)['access_token']
    check(rpc('save_state', t, data={}, rev=0, client=1)[0] == 403, 'saved before the terms were accepted')
    rpc('accept_terms', t, version=TERMS)
    code, got = rpc('save_state', t, data={**ONLY, 'xp': 5}, rev=0, client=1)
    check(code == 200 and got.get('ok') is True, f'a save is not taken: {code} {got}')
    data = rpc('load_me', t)[1]['data']
    check(data == {'xp': 5}, f'what must stay on the device was kept: {sorted(data)}')
    code, got = rpc('save_state', t, data={'xp': 9}, rev=1, client=0)
    check(got.get('code') == 'NT001', f'a version that is too old saves: {code}')
    for table in ('profiles', 'user_state'):
        code, rows = api(f'/rest/v1/{table}?select=user_id', 'GET', token=t)
        check(code == 200 and rows == [{'user_id': uid}], f'{table}: not exactly the own row ({code})')
        check(api(f'/rest/v1/{table}?user_id=eq.{other}', 'DELETE', token=t)[0] in (401, 403), f'{table}: rows can be deleted')
    check(api(f'/rest/v1/profiles?user_id=eq.{uid}', 'PATCH', {'role': 'admin'}, token=t)[0] in (401, 403), 'a user can make themselves admin')
    check(api('/rest/v1/audit_log?select=id', 'GET', token=t)[0] in (401, 403), 'a user reads the log')
    check(rpc('admin_users', t)[0] == 403, 'a user calls an admin function')
    check(rpc('load_me', None)[0] in (401, 403), 'the database answers without a sign-in')
    code, got = api('/auth/v1/signup', body={'email': f'smoke-{secrets.token_hex(4)}@neto.invalid', 'password': 'neto:' + E.PASSWORD})
    check(code >= 400, 'anybody can sign up')
    if code < 400:
        people.ids.append(got.get('id') or got['user']['id'])


def totp(secret):
    key = base64.b32decode(secret + '=' * (-len(secret) % 8))
    h = hmac.digest(key, struct.pack('>Q', int(time.time()) // 30), 'sha1')
    at = h[-1] & 15
    return f"{(struct.unpack('>I', h[at:at + 4])[0] & 0x7FFFFFFF) % 1000000:06d}"


def admin_steps(people, check):
    _, _, email = people.add('admin', role='admin', email=f'smoke-{secrets.token_hex(4)}@example.com')
    t = sign_in(email)['access_token']
    fn = lambda body, token: api('/functions/v1/admin', body=body, token=token)  # noqa: E731
    name = f'smoke-made-{secrets.token_hex(4)}'
    make = {'action': 'create', 'username': name, 'password': E.PASSWORD, 'name': 'Made', 'minor': False}
    check(fn(make, t)[0] == 403, 'the admin function works without the second factor')
    factor = api('/auth/v1/factors', body={'factor_type': 'totp', 'friendly_name': 'smoke'}, token=t)[1]
    step = api(f"/auth/v1/factors/{factor['id']}/challenge", body={}, token=t)[1]
    code, up = api(f"/auth/v1/factors/{factor['id']}/verify", body={'challenge_id': step['id'], 'code': totp(factor['totp']['secret'])}, token=t)
    check(code == 200, f'the second factor was not taken: {code}')
    t = up['access_token']
    code, made = fn(make, t)
    if code != 200 or not made.get('id'):  # nothing after this can work
        raise AssertionError(f'the admin function made no user: {code} {made}')
    people.ids.append(made['id'])
    got = sign_in(name + '@neto.invalid')
    check(rpc('load_me', got['access_token'])[1]['id'] == made['id'], 'the new user cannot start')
    rpc('admin_sign_out', t, user=made['id'])
    check(rpc('load_me', got['access_token'])[1] is None, 'signing out from afar does not end the session')
    check(api('/auth/v1/token?grant_type=refresh_token', body={'refresh_token': got['refresh_token']})[0] >= 400, 'a session that was ended goes on')
    code, _ = fn({'action': 'password', 'id': made['id'], 'password': secrets.token_hex(8)}, t)
    check(code == 200, f'a new password was not set: {code}')
    check(api('/auth/v1/token?grant_type=password', body={'email': name + '@neto.invalid', 'password': 'neto:' + E.PASSWORD})[0] >= 400, 'the old password still works')
    check(fn({'action': 'delete', 'id': made['id'], 'username': name}, t)[0] == 200, 'the user was not deleted')


def main(args):
    E.SITE = SITE + '/'
    check, people = Check(), People()
    steps = {'refusals': lambda b: refusals(people, check), 'two devices': lambda b: two_devices(b, people, check)}
    if '--admin' in args:
        steps['admin'] = lambda b: admin_steps(people, check)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for name, step in steps.items():
                try:
                    step(browser)
                except Exception as e:
                    check(False, f'{name}: {type(e).__name__}: {str(e)[:400]}')
                print(name, 'done', flush=True)
            browser.close()
    finally:
        with contextlib.suppress(OSError):
            left = people.leave()
            if left and '--admin' not in args:  # an admin can't be deleted, by design
                check(False, f'{len(left)} made-up users were not deleted')
    for f in check.failures:
        print('FAIL', f.replace(SITE, 'SITE').replace(CONF['url'], 'PROJECT'))
    print('smoke:', 'FAILED' if check.failures else 'ok')
    sys.exit(bool(check.failures))


if __name__ == '__main__':
    main(sys.argv[1:])
