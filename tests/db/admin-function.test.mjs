// The admin edge function (supabase/functions/admin/handler.js) on the real migrations, with a stand-in for
// Supabase's Auth API that works on the same tables.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, beforeEach, test } from 'node:test';
import { DOMAIN, PASS, makeHandler } from '../../supabase/functions/admin/handler.js';
import { database } from './supabase.mjs';

const SITE = 'https://neto.example';
const PW = randomUUID().slice(0, 8);
let d, admin, a, tokens, calls, fail, handle;
const passwords = {};

const result = async (f) => {
  try {
    return { data: await f(), error: null };
  } catch (error) {
    return { data: null, error };
  }
};
const step = (name, f) => (...args) => {
  calls.push(name);
  return fail === name ? { data: null, error: { code: 'down', message: 'a@neto.invalid' } } : result(() => f(...args));
};
const auth = {
  createUser: step('createUser', async ({ email, password }) => {
    if (await d.one('select 1 from auth.users where email = $1', [email])) throw { code: 'email_exists' };
    const id = await d.newLogin(email);
    passwords[id] = password;
    return { user: { id, email } };
  }),
  getUserById: step('getUserById', async (id) => {
    const user = await d.one('select id, email from auth.users where id = $1', [id]);
    if (!user) throw { code: 'user_not_found' };
    return { user };
  }),
  updateUserById: step('updateUserById', async (id, v) => {
    if (v.password) passwords[id] = v.password;
  }),
  deleteUser: step('deleteUser', (id) => d.db.query('delete from auth.users where id = $1', [id])),
};
const caller = (token) => ({
  rpc: (fn, args) =>
    result(async () => {
      const names = Object.keys(args);
      const list = names.map((n, i) => `${n} => $${i + 1}`).join(', ');
      return (await d.as(tokens[token], `select public.${fn}(${list}) as r`, Object.values(args)))[0].r;
    }),
});
const send = async (body, { token = 'admin', origin = SITE, method = 'POST' } = {}) => {
  const headers = { ...(token && { authorization: 'Bearer ' + token }), ...(origin && { origin }) };
  const req = new Request('https://fn.example/admin', {
    method,
    headers,
    ...(method === 'POST' && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
  const res = await handle(req);
  const raw = await res.text();
  return { status: res.status, res, ...(raw ? JSON.parse(raw) : {}) };
};
const users = async () => (await d.db.query('select email from auth.users order by email')).rows.map((r) => r.email);

before(async () => {
  d = await database();
  handle = makeHandler({ caller, auth, origins: [SITE] });
});
beforeEach(async () => {
  await d.db.exec(`update public.profiles set role = 'user'; delete from auth.users; delete from public.audit_log;`);
  calls = [];
  fail = '';
  const id = await d.newLogin('admin@example.com');
  await d.db.query('select private.make_admin($1, $2)', ['admin@example.com', 'Admin']);
  admin = await d.signIn(id, 'aal2');
  tokens = { admin, half: { ...admin, aal: 'aal1' } };
  a = await d.signIn((await send({ action: 'create', username: ' Dana', password: PW, name: 'A' })).id);
  tokens.a = a;
  tokens.a2 = { ...a, aal: 'aal2' };
  calls = [];
});

test('only the admin with a second factor gets in, and the secret key is not used before that', async () => {
  const body = { action: 'delete', id: a.id, username: 'dana' };
  for (const token of ['a', 'a2', 'half', 'unknown']) assert.equal((await send(body, { token })).status, 403, token);
  assert.equal((await send(body, { token: '' })).status, 401);
  await d.db.query('delete from auth.sessions where user_id = $1', [admin.id]);
  assert.equal((await send(body)).status, 403);
  assert.deepEqual(calls, []);
});

test('only the site can call it from a browser', async () => {
  const other = await send({}, { origin: 'https://evil.example' });
  assert.equal(other.status, 403);
  assert.equal(other.res.headers.get('access-control-allow-origin'), null);
  const pre = await send(null, { method: 'OPTIONS', token: '' });
  assert.deepEqual([pre.status, pre.res.headers.get('access-control-allow-origin')], [204, SITE]);
  assert.equal((await send(null, { method: 'GET' })).status, 405);
});

test('create: a sign-in with a user name and a simple password', async () => {
  const r = await send({ action: 'create', username: 'Noa', password: PW, name: ' Noa ' });
  assert.equal(r.status, 200);
  const p = await d.one('select name, role, active from public.profiles where user_id = $1', [r.id]);
  assert.deepEqual(p, { name: 'Noa', role: 'user', active: true });
  assert.ok((await users()).includes('noa' + DOMAIN));
  assert.equal(passwords[r.id], PASS + PW);
  assert.equal((await send({ action: 'create', username: 'noa', password: PW, name: 'x' })).error, 'username_taken');
  assert.ok((await d.call(admin, 'admin_users')).some((u) => u.username === 'noa'));
});

test('create: wrong details make nothing', async () => {
  const had = await users();
  const ok = { username: 'xy', password: PW, name: 'x' };
  for (const b of [{ username: 'x' }, { username: 'שלום' }, { username: 'a b' }, { username: 'a@b.co' }, { password: '1234' }, { password: 54321 }, { name: ' ' }, { name: 'x'.repeat(81) }])
    assert.equal((await send({ action: 'create', ...ok, ...b })).status, 400, JSON.stringify(b));
  // the profile is refused after the sign-in was made: it is taken back
  assert.equal((await send({ action: 'create', ...ok, minor: true, guardian: 'P' })).status, 400);
  await d.db.exec('alter table public.profiles add constraint tmp check (name <> $$bad$$)');
  assert.equal((await send({ action: 'create', ...ok, name: 'bad' })).status, 500);
  await d.db.exec('alter table public.profiles drop constraint tmp');
  assert.deepEqual(await users(), had);
});

test('create: a minor is active only with a recorded consent', async () => {
  const kid = { action: 'create', password: PW, name: 'K', minor: true };
  const no = await send({ ...kid, username: 'k1' });
  const yes = await send({ ...kid, username: 'k2', guardian: 'Parent', consentVersion: '2027-01-01' });
  const active = await d.db.query('select active from public.profiles where user_id in ($1, $2) order by active', [no.id, yes.id]);
  assert.deepEqual(active.rows, [{ active: false }, { active: true }]);
});

test('password: a new one, and every open session ends right away', async () => {
  assert.ok(await d.call(a, 'load_me'));
  assert.equal((await send({ action: 'password', id: a.id, password: '123' })).error, 'bad_password');
  assert.equal((await send({ action: 'password', id: a.id, password: 'abcde' })).status, 200);
  assert.equal(passwords[a.id], PASS + 'abcde');
  assert.equal(await d.call(a, 'load_me'), null);
});

test('delete needs the user name typed', async () => {
  assert.equal((await send({ action: 'delete', id: a.id, username: 'other' })).error, 'name_mismatch');
  assert.equal((await send({ action: 'delete', id: a.id, username: 'Dana' })).status, 200);
  assert.deepEqual(await users(), ['admin@example.com']);
  assert.equal((await send({ action: 'delete', id: a.id, username: 'dana' })).error, 'no_user');
});

test('the admin cannot use it on their own account', async () => {
  for (const action of ['password', 'delete'])
    assert.equal((await send({ action, id: admin.id, username: 'admin', password: PW })).error, 'own_account', action);
});

test('bad requests are refused, and an error tells nothing about the user', async (t) => {
  for (const b of ['', '[', '[]', 'null', { action: 'nope' }, { action: 'constructor' }, { action: 'password' }, { action: 'delete', id: "1' or 1=1" }])
    assert.equal((await send(b)).status, 400, JSON.stringify(b));
  assert.equal((await send('x'.repeat(5000))).status, 413);
  const log = t.mock.method(console, 'error', () => {});
  fail = 'updateUserById';
  const r = await send({ action: 'password', id: a.id, password: PW });
  assert.deepEqual([r.status, r.error], [500, 'failed']);
  assert.ok(!JSON.stringify(log.mock.calls.map((c) => c.arguments)).includes('neto.invalid'));
});

test('the log says what was done, without the password', async () => {
  await send({ action: 'password', id: a.id, password: PW });
  const log = await d.db.query('select action, detail from public.audit_log order by id');
  assert.deepEqual(log.rows.map((r) => r.action), ['create', 'password', 'signout']);
  assert.ok(!JSON.stringify(log.rows).includes(PW));
});
