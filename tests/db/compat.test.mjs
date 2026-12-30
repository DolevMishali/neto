// The database gate (tests/compat/schema.mjs) lets through what the live version can live with, and stops the rest.
// Made-up migrations on top of the real ones; made-up people only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { clientOf, schemaProblems } from '../compat/schema.mjs';
import { migrations } from './supabase.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'neto-compat-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
let n = 0;
function withMigration(sql, change, client = clientOf(ROOT)) {
  const root = path.join(TMP, String(++n)),
    dir = path.join(root, 'supabase/migrations');
  fs.cpSync(path.join(ROOT, 'supabase/migrations'), dir, { recursive: true });
  fs.mkdirSync(path.join(root, 'src/js/account'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src/js/account/client.js'), `const CLIENT_V = ${client};\n`);
  if (sql) fs.writeFileSync(path.join(dir, '20991231000001_new.sql'), sql);
  change?.(dir);
  return root;
}
const check = async (sql, change) => (await schemaProblems(ROOT, withMigration(sql, change))).bad.join('\n');

test('nothing new, and an addition, are compatible', async () => {
  const same = await schemaProblems(ROOT);
  assert.deepEqual([same.bad, same.added], [[], []]);
  const more = await schemaProblems(ROOT, withMigration("alter table public.profiles add column nick text; insert into public.features (key, name, sort) values ('tool-new', 'New', 999);"));
  assert.deepEqual(more.bad, []);
  assert.notEqual(more.fingerprint, same.fingerprint); // --db-applied can tell the two apart
});

const BAD = {
  'a column is gone': ['alter table public.profiles rename column guardian_name to parent;', /guardian_name is gone/],
  'a column may no longer be empty': ["alter table public.profiles drop constraint consent_is_whole; update public.profiles set guardian_name = '-' where guardian_name is null; alter table public.profiles alter column guardian_name set not null;", /guardian_name changed its type or may no longer be empty/],
  'a function is gone': ['drop function public.load_me();', /load_me\(\) is gone/],
  'nobody may call it': ['revoke execute on function public.save_state(jsonb, integer, integer) from authenticated;', /save_state.*who may call it/],
  'open to everybody': ['grant execute on function public.load_me() to anon;', /load_me.*not signed in/],
  'row rules off': ['alter table public.user_state disable row level security;', /user_state is not closed/],
  'progress is changed': ["update public.user_state set data = data - 'gm';", /user_state: rows that people already had/],
  'a parent is forgotten': ['update public.profiles set active = false, guardian_name = null, guardian_consent_at = null, guardian_consent_version = null where minor;', /profiles: rows that people already had/],
  'people are signed out': ['delete from auth.sessions;', /auth\.sessions: rows/],
  'an account is gone': ["delete from auth.users where email = 'dana@neto.invalid';", /auth\.users: rows/],
  'a feature is gone': ["delete from public.features where key = 'reels';", /public\.features: rows/],
  'a row is added to an account': ["insert into public.user_features (user_id, key, is_on) select user_id, 'reels', false from public.profiles where name = 'dana';", /user_features: rows/],
  'an error half way': ['alter table public.no_such add column x int;', /stopped by the database/],
};
for (const [name, [sql, re]] of Object.entries(BAD)) test(`stops: ${name}`, async () => assert.match(await check(sql), re));

test('stops: a function that answers otherwise, though it looks the same', async () => {
  const first = migrations().find((f) => fs.readFileSync(path.join(ROOT, 'supabase/migrations', f), 'utf8').includes('function public.save_state('));
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations', first), 'utf8').replace(/\r/g, '');
  const from = sql.search(/create (or replace )?function public\.save_state\(p_data jsonb, p_rev integer, p_client/),
    end = sql.indexOf('$$;', from) + 3;
  const now = sql.slice(from, end).replace(/create (or replace )?function/, 'create or replace function').replace(/'rev'/g, "'revision'");
  assert.ok(from > 0 && now.includes("'revision'"));
  assert.match(await check(now), /a save of the live version is not taken/);
});

test('older versions are stopped only when the new one has a higher number', async () => {
  const up = clientOf(ROOT) + 1,
    raise = `update private.client set min_v = ${up};`;
  const r = await schemaProblems(ROOT, withMigration(raise, null, up));
  assert.deepEqual([r.bad, r.stopped], [[], true]);
  assert.equal((await schemaProblems(ROOT)).stopped, false);
  assert.match((await schemaProblems(ROOT, withMigration(raise))).bad.join(), /raise CLIENT_V/);
});

test('stops: a file that was already applied is edited, removed or preceded', async () => {
  const [first] = migrations();
  assert.match(await check('', (d) => fs.appendFileSync(path.join(d, first), '-- x\n')), /must not change/);
  assert.match(await check('', (d) => fs.rmSync(path.join(d, first))), /must not change/);
  assert.match(await check('', (d) => fs.writeFileSync(path.join(d, '20200101000000_early.sql'), 'select 1;')), /sorts before/);
});
