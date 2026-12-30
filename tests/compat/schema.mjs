// Can the version that is live go on working with the database of this one, and does everybody keep what they have?
// The live migrations, made-up people (also a minor with a parent's consent), then the new migrations on top of them.
// Or, when a new migration raises private.client.min_v above the live version: is every save of it turned away, whole?
//   node tests/compat/schema.mjs <folder of the live version>     exit 1 = not compatible; prints SCHEMA <fingerprint>
//   and LIVE together (both versions work side by side) or LIVE stopped
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { pathToFileURL } from 'node:url';
import { database, migrations } from '../db/supabase.mjs';
import { GOOD } from '../fixtures/state.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const MINOR_ONLY = ['bud', 'rf', 'rg', 'ev', 'mq', 'mt'];
const urlOf = (root) => pathToFileURL(path.join(root, 'supabase/migrations') + path.sep);
const plain = (x) => JSON.parse(JSON.stringify(x));

// the number a version sends with each save; the version of 27.12.2026 sends none
export const clientOf = (root) => Number(fs.readFileSync(path.join(root, 'src/js/account/client.js'), 'utf8').match(/^const CLIENT_V = (\d+);$/m)?.[1] ?? 0);
const saveAs = (d, v, who, data, rev) => (v ? d.save(who, data, rev, v) : d.call(who, 'save_state', data, rev));

async function people(d, v) {
  const made = {};
  const admin = await d.newLogin('admin@example.com');
  await d.db.query('select private.make_admin($1, $2)', ['admin@example.com', 'Admin']);
  made.admin = await d.signIn(admin, 'aal2');
  for (const [name, minor, parent] of [['dana', false, null], ['kid', true, 'Parent One'], ['waits', true, null], ['off', false, null]]) {
    const id = await d.newLogin(`${name}@neto.invalid`);
    await d.call(made.admin, 'admin_add_profile', id, name, minor, parent, parent ? '2027-01-01' : null);
    made[name] = await d.signIn(id);
    if (name === 'waits') continue;
    await d.call(made[name], 'accept_terms', '2027-01-01');
    await saveAs(d, v, made[name], { ...GOOD, sv: { phone: 5 } }, 0);
  }
  await d.call(made.admin, 'admin_set_active', made.off.id, false);
  await d.call(made.admin, 'admin_set_feature', made.kid.id, 'reels', false);
  return made;
}
async function shape(d) {
  const rows = async (q) => (await d.db.query(q)).rows;
  return {
    columns: await rows(`select table_name t, column_name c, data_type || ' ' || udt_name as type, is_nullable = 'YES' as empty
      from information_schema.columns where table_schema = 'public' order by 1, 2`),
    functions: await rows(`select n.nspname || '.' || p.proname || '(' || pg_get_function_arguments(p.oid) || ')' as f, pg_get_function_result(p.oid) as r,
      has_function_privilege('authenticated', p.oid, 'execute') as user, has_function_privilege('anon', p.oid, 'execute') as anyone
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`),
    tables: await rows(`select c.relname as t, c.relrowsecurity as rls, has_table_privilege('anon', c.oid, 'select, insert, update, delete') as anyone,
      has_table_privilege('authenticated', c.oid, 'insert, update, delete') as writes
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'`),
  };
}
// every row, in the columns the live version knows; and who can sign in, with the sessions that are open
async function content(d, columns) {
  const out = {};
  const byTable = Object.groupBy(columns, (x) => x.t);
  for (const [t, cs] of [...Object.entries(byTable).map(([t, cs]) => [`public.${t}`, cs.map((x) => `"${x.c}"`)]), ['auth.users', ['id', 'email']], ['auth.sessions', ['id', 'user_id']]])
    out[t] = plain((await d.db.query(`select to_jsonb(x) as r from (select ${cs.join(', ')} from ${t}) x`)).rows.map((x) => JSON.stringify(x.r)).sort());
  return out;
}
// what the live version asks for, as it asks
async function liveClient(d, who, say, v, stopped) {
  const ok = (cond, text) => cond || say(text);
  for (const name of ['dana', 'kid']) {
    const me = who[name],
      was = await d.call(me, 'load_me');
    if (!ok(was, `${name}: a session that was open no longer opens the account`)) continue;
    for (const k of ['id', 'name', 'role', 'minor', 'terms', 'rev', 'data', 'features']) ok(k in was, `load_me no longer gives ${k}`);
    ok(was.id === me.id && was.minor === (name === 'kid') && was.terms === '2027-01-01' && was.rev === 1, `${name}: load_me gives another account, age group, terms or revision`);
    const want = { ...GOOD, sv: { phone: 5 } };
    if (name === 'kid') MINOR_ONLY.forEach((k) => delete want[k]);
    ok(same(was.data, plain(want)), `${name}: the saved progress is not what was saved`);
    if (stopped) {
      const code = await saveAs(d, v, me, { ...GOOD, xp: 999 }, was.rev).then(() => 'taken', (e) => e.code);
      ok(code === 'NT001', `${name}: a save of a version that must stop was not turned away (${code})`);
      ok(same(await d.call(me, 'load_me'), was), `${name}: a save that was turned away changed something`);
      continue;
    }
    const more = { ...GOOD, xp: GOOD.xp + 10, done: { ...GOOD.done, 'new-0': 90 }, someday: { a: 1 }, sv: { phone: 6 } };
    const saved = await saveAs(d, v, me, more, was.rev);
    ok(saved && saved.ok === true && saved.rev === was.rev + 1, `${name}: a save of the live version is not taken`);
    const late = await saveAs(d, v, me, { ...GOOD, done: {} }, was.rev);
    ok(late && late.ok === false && late.rev === was.rev + 1 && same(late.data?.done, more.done), `${name}: a save on an old copy is not turned away with the newest one`);
    const now = await d.call(me, 'load_me');
    ok(same(now?.data?.gm, GOOD.gm) && same(now?.data?.someday, { a: 1 }) && now?.data?.xp === more.xp, `${name}: coins, points or a key the server does not know were lost`);
    if (name === 'kid') ok(!MINOR_ONLY.some((k) => k in (now?.data || {})), "a minor's budget or answers were kept on the server");
  }
  ok((await d.call(who.off, 'load_me')) === null, 'an account that is off opens');
  const users = await d.call(who.admin, 'admin_users'),
    kid = users.find((u) => u.id === who.kid.id);
  ok(kid && kid.minor && kid.guardian === 'Parent One' && kid.consentAt, "the admin no longer sees the parent's consent");
  const id = await d.newLogin('later@neto.invalid');
  await d.call(who.admin, 'admin_add_profile', id, 'later', true, 'Parent Two', '2027-01-01');
  ok(await d.call(await d.signIn(id), 'load_me'), 'a new minor with consent cannot start');
  await d.call(who.admin, 'admin_sign_out', who.dana.id);
  ok((await d.call(who.dana, 'load_me')) === null, 'signing out does not work');
}
export async function fingerprint(d) {
  return (await d.db.query(fs.readFileSync(path.join(ROOT, 'scripts/schema-fingerprint.sql'), 'utf8'))).rows[0].fingerprint;
}
export async function schemaProblems(liveRoot, newRoot = ROOT) {
  const bad = [],
    say = (x) => void bad.push(x);
  const [from, to] = [liveRoot, newRoot].map(urlOf),
    [old, all] = [from, to].map((u) => migrations(u)),
    text = (u, f) => fs.readFileSync(new URL(f, u), 'utf8').replace(/\r/g, '');
  for (const f of old) if (!all.includes(f) || text(from, f) !== text(to, f)) say(`${f} was already applied and must not change: write a new file`);
  const added = all.filter((f) => !old.includes(f));
  if (added.some((f) => f < old.at(-1))) say('a new migration sorts before one that was already applied');
  if (bad.length) return { bad, added };
  const v = clientOf(liveRoot),
    d = await database(from, old);
  try {
    const who = await people(d, v),
      was = await shape(d),
      before = await content(d, was.columns);
    for (const f of added) await d.db.exec(text(to, f));
    const now = await shape(d);
    for (const x of was.columns) {
      const y = now.columns.find((c) => c.t === x.t && c.c === x.c);
      if (!y) say(`column ${x.t}.${x.c} is gone`);
      else if (y.type !== x.type || (x.empty && !y.empty)) say(`column ${x.t}.${x.c} changed its type or may no longer be empty`);
    }
    for (const x of was.functions) {
      const y = now.functions.find((f) => f.f === x.f && f.r === x.r);
      if (!y) say(`function ${x.f} is gone or changed what it takes or gives`);
      else if (x.user !== y.user) say(`function ${x.f}: who may call it changed`);
    }
    for (const f of now.functions) if (f.anyone) say(`function ${f.f} is open to people who are not signed in`);
    for (const t of now.tables) if (!t.rls || t.anyone || t.writes) say(`table ${t.t} is not closed (row rules off, or open rights)`);
    if (bad.length) return { bad, added }; // the calls below would only repeat it
    const after = await content(d, was.columns);
    // a new feature is a new row in features, and the only addition a migration may make; elsewhere nothing changes at all
    const kept = (t) => (t === 'public.features' ? before[t].every((x) => after[t].includes(x)) : same(before[t], after[t]));
    for (const t of Object.keys(before)) if (!kept(t)) say(`${t}: rows that people already had were changed or removed`);
    const min = (await d.one('select private.client_min() as v')).v;
    if (min > clientOf(newRoot)) say(`the database takes saves from version ${min} on, and this one is ${clientOf(newRoot)}: raise CLIENT_V`);
    await liveClient(d, who, say, v, v < min);
    return { bad, added, fingerprint: await fingerprint(d), stopped: v < min };
  } catch (e) {
    say(`stopped by the database (${e.code || e.name}): ${e.message}`); // made-up people only, so the text may be shown
    return { bad, added };
  } finally {
    await d.db.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await schemaProblems(path.resolve(process.argv[2] || ''));
  r.bad.forEach((x) => console.log('NOT COMPATIBLE', x));
  console.log(`new migrations: ${r.added.join(', ') || 'none'}`);
  if (r.fingerprint) console.log(`SCHEMA ${r.fingerprint}\nLIVE ${r.stopped ? 'stopped' : 'together'}`);
  process.exitCode = r.bad.length || !r.fingerprint ? 1 : 0;
}
