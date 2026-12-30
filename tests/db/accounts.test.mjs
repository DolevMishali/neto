// Who can see and change what (supabase/migrations), tried the way an attacker with a valid token would.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, beforeEach, test } from 'node:test';
import { database } from './supabase.mjs';

const TERMS = '2027-01-01';
const DENIED = /permission denied|not allowed/;
let d, admin, a, b;

const add = async (email, minor = false, guardian = null) => {
  const id = await d.newLogin(email);
  await d.call(admin, 'admin_add_profile', id, email.split('@')[0], minor, guardian, guardian && TERMS);
  return id;
};
const user = async (email, ...more) => {
  const u = await d.signIn(await add(email, ...more));
  await d.call(u, 'accept_terms', TERMS);
  return u;
};
const progress = (u) => d.one('select lessons, tests, xp, streak from public.user_progress where user_id = $1', [u.id]);

before(async () => {
  d = await database();
});
beforeEach(async () => {
  await d.db.exec(`update public.profiles set role = 'user'; delete from auth.users; delete from public.audit_log;`);
  const id = await d.newLogin('admin@example.com');
  await d.db.query('select private.make_admin($1, $2)', ['Admin@example.com', 'Admin']);
  admin = await d.signIn(id, 'aal2');
  a = await user('a@example.com');
  b = await user('b@example.com');
});

test('every table has row security on, and no table can be written directly', async () => {
  const open = await d.db.query(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`);
  assert.deepEqual(open.rows, []);
  const rights = await d.db.query(`select grantee, table_name, privilege_type from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC') order by table_name`);
  assert.deepEqual(
    rights.rows.map((r) => [r.grantee, r.table_name, r.privilege_type].join(' ')),
    ['authenticated features SELECT', 'authenticated profiles SELECT', 'authenticated user_features SELECT', 'authenticated user_state SELECT'],
  );
});

test('without signing in nothing can be read or called', async () => {
  for (const t of ['profiles', 'user_state', 'user_progress', 'daily_usage', 'features', 'user_features', 'audit_log'])
    await assert.rejects(d.as(null, `select * from public.${t}`), DENIED, t);
  const fns = await d.db.query(`select p.oid::regprocedure::text as f from pg_proc p
    where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', p.oid, 'execute')`);
  assert.deepEqual(fns.rows, []);
});

test('a signed-in user can call only the functions meant for the app, and of the private ones only the two that load_me needs', async () => {
  const fns = await d.db.query(`select proname from pg_proc p where pronamespace = 'private'::regnamespace
    and has_function_privilege('authenticated', p.oid, 'execute') order by 1`);
  assert.deepEqual(fns.rows, [{ proname: 'client_min' }, { proname: 'me_ok' }]);
});

test('every function that runs with the owner\'s rights has a fixed search_path', async () => {
  const bad = await d.db.query(`select proname from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
    and not coalesce(proconfig::text, '') like '%search_path=%'`);
  assert.deepEqual(bad.rows, []);
});

test('a user sees only their own rows', async () => {
  await d.save(b, { bud: { inc: 9000 } }, 0);
  for (const t of ['profiles', 'user_state']) {
    const rows = await d.as(a, `select user_id from public.${t}`);
    assert.deepEqual(rows, [{ user_id: a.id }], t);
  }
  assert.equal((await d.as(a, 'select * from public.user_state where user_id = $1', [b.id])).length, 0);
  await assert.rejects(d.as(a, 'select * from public.user_progress'), DENIED);
  await assert.rejects(d.as(a, 'select * from public.audit_log'), DENIED);
});

test('a user cannot change or delete anything directly, not even their own row', async () => {
  for (const sql of [
    `update public.profiles set role = 'admin'`,
    `update public.profiles set active = true`,
    `update public.user_state set data = '{}'`,
    `delete from public.user_state`,
    `delete from public.profiles`,
    `insert into public.user_features values ('${a.id}', 'class', true)`,
    `insert into public.profiles (user_id, name) values (gen_random_uuid(), 'x')`,
  ])
    await assert.rejects(d.as(a, sql), DENIED, sql);
});

test('a user cannot call an admin function', async () => {
  const calls = [
    ['admin_users'], ['admin_user', b.id], ['admin_features'], ['admin_log', null],
    ['admin_add_profile', b.id, 'x', false, null, null], ['admin_update_profile', a.id, 'x', false, null, null],
    ['admin_set_active', b.id, false], ['admin_sign_out', b.id], ['admin_set_feature', a.id, 'class', true], ['admin_note', 'password', b.id],
  ];
  // the list above must stay complete: a new admin function has to be tried here too
  const all = await d.db.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'admin\\_%'`);
  assert.deepEqual(all.rows.map((r) => r.proname).sort(), ['admin_check', ...calls.map((c) => c[0])].sort());
  for (const who of [a, { ...a, aal: 'aal2' }, { ...admin, aal: 'aal1' }]) {
    assert.equal(await d.call(who, 'admin_check'), false);
    for (const [fn, ...args] of calls) await assert.rejects(d.call(who, fn, ...args), DENIED, fn);
  }
  assert.equal(await d.call(admin, 'admin_check'), true);
});

test('the admin does not get the saved state of others', async () => {
  await d.save(a, { bud: { inc: 12345 }, xp: 10 }, 0);
  assert.equal((await d.as(admin, 'select * from public.user_state where user_id = $1', [a.id])).length, 0);
  const seen = JSON.stringify([await d.call(admin, 'admin_users'), await d.call(admin, 'admin_user', a.id), await d.call(admin, 'admin_log', null)]);
  assert.ok(!seen.includes('12345'));
  assert.ok(!seen.includes('"bud"'));
});

test('switching off, signing out and 30 days each end access at once, with the same token', async () => {
  const blocked = async (who) => {
    assert.equal(await d.call(who, 'load_me'), null);
    await assert.rejects(d.save(who, {}, 0), DENIED);
    assert.equal((await d.as(who, 'select * from public.features')).length, 0);
  };
  await d.call(admin, 'admin_set_active', a.id, false);
  await blocked(a);
  await d.call(admin, 'admin_set_active', a.id, true);
  await blocked(a); // switching back on does not revive the old session
  assert.ok(await d.call(await d.signIn(a.id), 'load_me'));

  await d.call(admin, 'admin_sign_out', b.id);
  await blocked(b);
  const old = await d.signIn(b.id);
  await d.db.query(`update auth.sessions set created_at = now() - interval '31 days' where id = $1`, [old.session]);
  await blocked(old);
  await blocked({ ...old, session: admin.session }); // someone else's session
  await blocked({ ...old, session: undefined });
});

test('a sign-in without a profile gets nothing', async () => {
  const x = await d.signIn(await d.newLogin('stranger@example.com'));
  assert.equal(await d.call(x, 'load_me'), null);
  await assert.rejects(d.call(x, 'accept_terms', TERMS), DENIED);
});

test('there is one admin, who cannot be switched off, deleted or made an unapproved minor', async () => {
  await assert.rejects(d.db.query(`update public.profiles set role = 'admin' where user_id = $1`, [a.id]), /one_admin/);
  await assert.rejects(d.call(admin, 'admin_set_active', admin.id, false), /admin_is_active/);
  await assert.rejects(d.call(admin, 'admin_update_profile', admin.id, 'x', true, null, null), /admin_is_active/);
  await assert.rejects(d.db.query('delete from auth.users where id = $1', [admin.id]), /cannot be deleted/);
});

test('a minor is active only with a recorded consent', async () => {
  const id = await add('kid@example.com', true);
  const active = async () => (await d.one('select active from public.profiles where user_id = $1', [id])).active;
  assert.equal(await active(), false);
  await assert.rejects(d.call(admin, 'admin_set_active', id, true), /minor_needs_consent/);
  await assert.rejects(d.call(admin, 'admin_update_profile', id, 'kid', true, ' ', TERMS), /violates check/);
  await d.call(admin, 'admin_update_profile', id, 'kid', true, 'Parent', TERMS);
  await d.call(admin, 'admin_set_active', id, true);
  assert.equal(await active(), true);
  await d.call(admin, 'admin_update_profile', id, 'kid', true, null, null);
  assert.equal(await active(), false);
});

test('budget and tool answers of a minor never reach the server', async () => {
  const kid = await user('kid@example.com', true, 'Parent');
  const money = { bud: 1, rf: 1, rg: 1, ev: 1, mq: 1, mt: 1 };
  await d.save(kid, { ...money, xp: 5 }, 0);
  assert.deepEqual((await d.call(kid, 'load_me')).data, { xp: 5 });
  // an adult's account that turns out to be a minor's is cleaned
  await d.save(a, { ...money, xp: 7 }, 0);
  await d.call(admin, 'admin_update_profile', a.id, 'a', true, 'Parent', TERMS);
  assert.deepEqual((await d.call(a, 'load_me')).data, { xp: 7 });
});

test('saving: only on top of the newest state, and only after the terms', async () => {
  const x = await d.signIn(await add('x@example.com'));
  await assert.rejects(d.save(x, {}, 0), /terms not accepted/);
  assert.deepEqual(await d.save(a, { xp: 1 }, 0), { ok: true, rev: 1 });
  assert.deepEqual(await d.save(a, { xp: 2 }, 0), { ok: false, rev: 1, data: { xp: 1 } });
  assert.equal((await d.save(a, { xp: 2 }, null)).ok, false);
  assert.deepEqual(await d.save(a, { xp: 2 }, 1), { ok: true, rev: 2 });
  await assert.rejects(d.save(a, { x: 'a'.repeat(263000) }, 2), /too big/);
  await assert.rejects(d.as(a, `select public.save_state('[1]', 2, 1)`), /bad state/);
  assert.equal((await d.call(b, 'load_me')).rev, 0);
});

test('progress and daily use are worked out from the state', async () => {
  await d.save(a, { done: { l1: 1, l2: 1 }, ut: { t: { pass: '2027-01-02' }, u: { pass: null } }, xp: 40, streak: 3, opens: 9 }, 0);
  assert.deepEqual(await progress(a), { lessons: 2, tests: 1, xp: 40, streak: 3 });
  await d.save(a, { done: { l1: 1, l2: 1, l3: 1 }, xp: 50, opens: 10 }, 1);
  const { days } = await d.call(admin, 'admin_user', a.id);
  assert.equal(days.length, 1);
  assert.deepEqual([days[0].opens, days[0].lessons], [2, 1]); // progress brought in by the first save is not today's
  const row = (await d.call(admin, 'admin_users')).find((u) => u.id === a.id);
  assert.deepEqual([row.lessons, row.xp, row.username], [3, 50, 'a']);
});

test('wrong types in a state never stop a save', async () => {
  let rev = 0;
  for (const s of [{ done: 5, ut: [], xp: 'x', streak: null, opens: {} }, { xp: 1e300, ut: { t: 1 }, opens: -4 }, { xp: 2.7, done: null }, {}])
    assert.equal((await d.save(a, s, rev++)).ok, true, JSON.stringify(s));
  assert.deepEqual(await progress(a), { lessons: 0, tests: 0, xp: 0, streak: 0 });
});

test('features: a default for all, an exception per user, and back', async () => {
  const on = async (u) => (await d.call(u, 'load_me')).features.class;
  assert.equal(await on(a), false);
  await d.call(admin, 'admin_set_feature', a.id, 'class', true);
  assert.deepEqual([await on(a), await on(b)], [true, false]);
  await d.call(admin, 'admin_set_feature', a.id, 'class', null);
  assert.equal(await on(a), false);
  await d.call(admin, 'admin_set_feature', null, 'class', true);
  assert.equal(await on(b), true);
  await d.call(admin, 'admin_set_feature', null, 'class', false);
  await assert.rejects(d.call(admin, 'admin_set_feature', null, 'nope', true), /no such feature/);
});

test('deleting a sign-in removes everything about the user; the log keeps no name or email', async () => {
  await d.save(a, { xp: 1 }, 0);
  await d.call(admin, 'admin_set_feature', a.id, 'class', true);
  await d.db.query('delete from auth.users where id = $1', [a.id]);
  for (const t of ['profiles', 'user_state', 'user_progress', 'daily_usage', 'user_features'])
    assert.equal((await d.db.query(`select 1 from public.${t} where user_id = $1`, [a.id])).rows.length, 0, t);
  const log = await d.db.query('select action, detail from public.audit_log where target = $1 order by id', [a.id]);
  assert.deepEqual(log.rows.map((r) => r.action), ['create', 'feature']);
  assert.ok(!JSON.stringify(log.rows).includes('example.com'));
});

test('a version that is too old can load, but not save; the others are as before', async () => {
  const x = await user('old@example.com');
  assert.deepEqual(await d.save(x, { xp: 1 }, 0), { ok: true, rev: 1 });
  await d.db.query('update private.client set min_v = 2');
  const was = await d.call(x, 'load_me');
  assert.equal(was.min, 2);
  for (const f of [() => d.save(x, { xp: 5 }, 1, 1), () => d.save(x, { xp: 5 }, 1, null), () => d.call(x, 'save_state', { xp: 5 }, 1)])
    await assert.rejects(f, (e) => e.code === 'NT001');
  assert.deepEqual(await d.call(x, 'load_me'), was);
  assert.deepEqual(await d.save(x, { xp: 5 }, 1, 2), { ok: true, rev: 2 });
  await d.db.query('update private.client set min_v = 1');
  await assert.rejects(d.as(x, 'update private.client set min_v = 0'), /permission denied/);
  await assert.rejects(d.as(null, `select public.save_state('{}', 0, 9)`), /permission denied/);
});

test('the reset of progress: everybody starts again, and nothing else changes', async () => {
  const x = await user('again@example.com');
  await d.save(x, { xp: 30, done: { a: 90 }, opens: 3 }, 0);
  const kept = async () => JSON.stringify(await Promise.all(['public.profiles', 'auth.users', 'auth.sessions', 'public.user_features', 'public.features'].map((t) => d.db.query(`select * from ${t} order by 1, 2`).then((r) => r.rows))));
  const was = await kept();
  await d.db.exec(readFileSync(new URL('../../scripts/reset-progress.sql', import.meta.url), 'utf8'));
  assert.equal(await kept(), was);
  assert.deepEqual([(await d.call(x, 'load_me')).data, (await d.call(x, 'load_me')).rev], [{}, 2]);
  assert.equal((await d.one("select count(*)::int as n from public.user_state where data <> '{}'")).n, 0);
  assert.equal((await d.one('select coalesce(sum(xp + lessons + tests + streak), 0)::int as n from public.user_progress')).n, 0);
  assert.equal((await d.one('select count(*)::int as n from public.daily_usage')).n, 0);
  assert.equal((await d.save(x, { xp: 99 }, 1)).ok, false); // a copy from before cannot be saved over it
  assert.equal((await d.save(x, { xp: 10 }, 2)).ok, true);
});
