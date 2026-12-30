// What a backup of the accounts holds, how it is put back, and how the file is locked. No network here:
// `db` is { rows(table), upsert(table, rows), clear(table, userIds), users(), createUser({email, password}) }.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

const TABLES = ['profiles', 'user_state', 'user_progress', 'daily_usage', 'features', 'user_features', 'audit_log'];

export async function dump(db) {
  const out = { app: 'neto-accounts', v: 1, at: new Date().toISOString(), users: await db.users(), tables: {} };
  for (const t of TABLES) out.tables[t] = await db.rows(t);
  return out;
}

/* Into a project that has the tables and the admin, but no users yet. Passwords are not in a backup (Supabase does
   not hand them out), so everybody gets `password`. The log is kept in the file only. */
export async function restore(db, data, password) {
  if (!data || data.app !== 'neto-accounts' || data.v !== 1) throw new Error('This is not a backup of Neto accounts');
  if ((await db.rows('profiles')).some((p) => p.role !== 'admin')) throw new Error('The project already has users: restore only into an empty one');
  const t = data.tables,
    email = new Map(data.users.map((u) => [u.id, u.email])),
    ids = new Map();
  const people = t.profiles.filter((p) => p.role !== 'admin' && email.has(p.user_id));
  for (const p of people) ids.set(p.user_id, await db.createUser({ email: email.get(p.user_id), password }));
  const mine = (rows) => rows.filter((r) => ids.has(r.user_id)).map((r) => ({ ...r, user_id: ids.get(r.user_id) }));
  await db.upsert('features', t.features);
  await db.upsert('profiles', mine(people));
  await db.upsert('user_state', mine(t.user_state));
  // saving a state makes the database count progress and today's use: put the real numbers back over that
  await db.clear('daily_usage', [...ids.values()]);
  await db.upsert('user_progress', mine(t.user_progress));
  await db.upsert('daily_usage', mine(t.daily_usage));
  await db.upsert('user_features', mine(t.user_features));
  return ids.size;
}

const MAGIC = Buffer.from('NETOBK1\n');
const keyOf = (pass, salt) => scryptSync(pass, salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 });
export function lock(data, pass) {
  const salt = randomBytes(16),
    iv = randomBytes(12),
    c = createCipheriv('aes-256-gcm', keyOf(pass, salt), iv);
  const body = Buffer.concat([c.update(JSON.stringify(data), 'utf8'), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}
export function unlock(file, pass) {
  if (!file.subarray(0, 8).equals(MAGIC)) throw new Error('This is not a Neto backup file');
  const d = createDecipheriv('aes-256-gcm', keyOf(pass, file.subarray(8, 24)), file.subarray(24, 36));
  d.setAuthTag(file.subarray(36, 52));
  try {
    return JSON.parse(Buffer.concat([d.update(file.subarray(52)), d.final()]).toString('utf8'));
  } catch {
    throw new Error('Wrong password, or the file is damaged');
  }
}
