// Backup and restore (scripts/lib-backup.mjs) from one project into another, with the rights of the secret key.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dump, lock, restore, unlock } from '../../scripts/lib-backup.mjs';
import { database } from './supabase.mjs';

const KEYS = { daily_usage: 'user_id, day', user_features: 'user_id, key', features: 'key' };
const adapter = (d, passwords = []) => {
  const run = (sql, params) =>
    d.db.transaction(async (tx) => {
      await tx.exec('set local role service_role');
      return (await tx.query(sql, params)).rows;
    });
  return {
    // through JSON, as the API sends it
    rows: async (t) => (await run(`select to_jsonb(x) as r from public.${t} x order by 1`)).map((x) => x.r),
    async upsert(t, rows) {
      if (!rows.length) return;
      const cols = Object.keys(rows[0]).join(', ');
      const set = Object.keys(rows[0]).map((c) => `${c} = excluded.${c}`).join(', ');
      await run(`insert into public.${t} (${cols}) select ${cols} from jsonb_populate_recordset(null::public.${t}, $1)
        on conflict (${KEYS[t] || 'user_id'}) do update set ${set}`, [JSON.stringify(rows)]);
    },
    clear: (t, ids) => run(`delete from public.${t} where user_id = any($1)`, [ids]),
    users: async () => (await d.db.query('select id, email from auth.users')).rows,
    createUser: async ({ email, password }) => {
      passwords.push(password);
      return d.newLogin(email);
    },
  };
};
async function project() {
  const d = await database();
  const id = await d.newLogin('admin@example.com');
  await d.db.query('select private.make_admin($1, $2)', ['admin@example.com', 'Admin']);
  return { ...d, admin: await d.signIn(id, 'aal2') };
}

test('a backup restores every user, with their progress, into a new project', async () => {
  const [from, to] = await Promise.all([project(), project()]);
  const ids = {};
  for (const [name, minor] of [['dana', false], ['kid', true]]) {
    ids[name] = await from.newLogin(`${name}@neto.invalid`);
    await from.call(from.admin, 'admin_add_profile', ids[name], name, minor, minor ? 'Parent' : null, minor ? '2027-01-01' : null);
    const u = await from.signIn(ids[name]);
    await from.call(u, 'accept_terms', '2027-01-01');
    await from.save(u, { done: { a: 80 }, xp: 10, opens: 1 }, 0);
    await from.save(u, { done: { a: 80, b: 90 }, xp: 25, opens: 3 }, 1);
  }
  await from.db.query(`insert into public.daily_usage values ($1, '2026-12-01', 4, 2)`, [ids.dana]);
  await from.call(from.admin, 'admin_set_feature', ids.dana, 'reels', false);
  await from.call(from.admin, 'admin_set_feature', null, 'class', true);
  await from.call(from.admin, 'admin_set_active', ids.kid, false);

  const file = lock(await dump(adapter(from)), 'a long password');
  assert.ok(!file.includes('dana'));
  assert.throws(() => unlock(file, 'another password'), /Wrong password/);
  const data = unlock(file, 'a long password');
  const passwords = [];
  assert.equal(await restore(adapter(to, passwords), data, 'first1'), 2);
  assert.deepEqual(passwords, ['first1', 'first1']);

  // equal but for the ids, which the new project chose
  const view = async (d) => {
    const out = await dump(adapter(d));
    const name = new Map(out.users.map((u) => [u.id, u.email]));
    const rows = {};
    for (const t of ['profiles', 'user_state', 'user_progress', 'daily_usage', 'features', 'user_features'])
      rows[t] = out.tables[t]
        .filter((r) => r.role !== 'admin' && name.get(r.user_id) !== 'admin@example.com')
        .map((r) => (r.user_id ? { ...r, user_id: name.get(r.user_id) } : r))
        .sort((a, b) => (JSON.stringify([a.user_id, a.day, a.key]) < JSON.stringify([b.user_id, b.day, b.key]) ? -1 : 1));
    return rows;
  };
  // the time of the last save is set again by the database only in the state itself
  assert.deepEqual(await view(to), await view(from));
  await assert.rejects(restore(adapter(to), data, 'first1'), /already has users/);
  await assert.rejects(restore(adapter(to), { app: 'neto' }, 'first1'), /not a backup/);
});
