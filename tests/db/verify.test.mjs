// The offline check of a backup (scripts/verify-backup.mjs) with made-up users.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { receipt, verify } from '../../scripts/verify-backup.mjs';
import { database } from './supabase.mjs';

test('a full backup is proven; one with a missing user or another form is not', async () => {
  const d = await database();
  const admin = await d.newLogin('admin@example.com');
  await d.db.query('select private.make_admin($1, $2)', ['admin@example.com', 'Admin']);
  const a = await d.signIn(admin, 'aal2');
  for (const [name, minor] of [['dana', false], ['kid', true]]) {
    const id = await d.newLogin(`${name}@neto.invalid`);
    await d.call(a, 'admin_add_profile', id, name, minor, minor ? 'Parent' : null, minor ? '2027-01-01' : null);
    const u = await d.signIn(id);
    await d.call(u, 'accept_terms', '2027-01-01');
    await d.save(u, { done: { a: 80 }, xp: 10, opens: 1 }, 0);
  }
  const data = { app: 'neto-accounts', v: 1, at: '2027-01-05T10:00:00.000Z', users: (await d.db.query('select id, email from auth.users')).rows, tables: {} };
  for (const t of ['profiles', 'user_state', 'user_progress', 'daily_usage', 'features', 'user_features', 'audit_log'])
    data.tables[t] = (await d.db.query(`select to_jsonb(x) as r from public.${t} x`)).rows.map((x) => x.r);
  const v = await verify(data);
  assert.ok(v.ok);
  assert.deepEqual([v.profiles, v.restored], [3, 2]);
  assert.ok(!v.lines.join().includes('dana') && !receipt('x', v).includes('dana')); // counts only
  const less = structuredClone(data);
  less.users = less.users.filter((u) => !u.email.startsWith('dana'));
  assert.equal((await verify(less)).ok, false);
  const odd = structuredClone(data);
  odd.tables.profiles.forEach((p) => (p.extra = 'dana'));
  await assert.rejects(verify(odd), (e) => /42703/.test(e.message) && !e.message.includes('dana'));
});
