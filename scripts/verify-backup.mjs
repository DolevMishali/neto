// Checks a locked Neto accounts backup on this computer only: opens it, restores it into a database in memory with the
// restore code of lib-backup.mjs, and compares. No network, and only counts are shown. When all is equal it writes
// <file>.verified.json (a hash and counts).
//   npm run accounts:verify -- <file.enc>
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { database } from '../tests/db/supabase.mjs';
import { dump, restore, unlock } from './lib-backup.mjs';

const KEYS = { daily_usage: 'user_id, day', user_features: 'user_id, key', features: 'key' };
const TABLES = ['profiles', 'user_state', 'user_progress', 'daily_usage', 'features', 'user_features'];
class Failed extends Error {}

function adapter(d) {
  const run = (sql, params) =>
    d.db.transaction(async (tx) => {
      await tx.exec('set local role service_role');
      return (await tx.query(sql, params)).rows;
    });
  return {
    rows: async (t) => (await run(`select to_jsonb(x) as r from public.${t} x order by 1`)).map((x) => x.r),
    async upsert(t, rows) {
      if (!rows.length) return;
      const cols = Object.keys(rows[0]).join(', '),
        set = Object.keys(rows[0]).map((c) => `${c} = excluded.${c}`).join(', ');
      await run(`insert into public.${t} (${cols}) select ${cols} from jsonb_populate_recordset(null::public.${t}, $1)
        on conflict (${KEYS[t] || 'user_id'}) do update set ${set}`, [JSON.stringify(rows)]);
    },
    clear: (t, ids) => run(`delete from public.${t} where user_id = any($1)`, [ids]),
    users: async () => (await d.db.query('select id, email from auth.users')).rows,
    createUser: ({ email }) => d.newLogin(email),
  };
}
// the same content whatever the order of keys and the way a time is written
const plain = (x) =>
  Array.isArray(x) ? x.map(plain)
  : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, plain(x[k])]))
  : typeof x === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:?\d\d)$/.test(x) ? new Date(x).toISOString()
  : x;
function view(data, table) {
  const name = new Map(data.users.map((u) => [u.id, u.email]));
  const admins = new Set(data.tables.profiles.filter((p) => p.role === 'admin').map((p) => p.user_id));
  return data.tables[table]
    .filter((r) => !admins.has(r.user_id))
    .map((r) => JSON.stringify(plain(r.user_id ? { ...r, user_id: name.get(r.user_id) } : r)))
    .sort();
}
export const receipt = (file, { taken, profiles, restored }) =>
  JSON.stringify({ sha256: createHash('sha256').update(file).digest('hex'), taken, profiles, restored, at: new Date().toISOString() });
export async function verify(data) {
  const d = await database();
  try {
    await d.db.exec("set timezone to 'UTC'");
    const people = data.tables.profiles.filter((p) => p.role !== 'admin').length;
    const n = await restore(adapter(d), data, 'only-in-memory');
    const back = await dump(adapter(d));
    const lines = [`taken at ${data.at}`, `profiles in the file: ${data.tables.profiles.length} (admin: ${data.tables.profiles.length - people})`, `log lines (kept in the file, not restored): ${data.tables.audit_log.length}`];
    let ok = n === people;
    lines.push(`users restored: ${n} of ${people}${ok ? '' : '  <-- MISSING'}`);
    for (const t of TABLES) {
      const a = view(data, t), b = view(back, t), left = new Set(b);
      const good = a.length === b.length && a.every((x) => left.has(x));
      ok &&= good;
      lines.push(`${t}: ${a.length} in the file, ${b.length} restored, ${good ? 'equal' : 'NOT EQUAL'}`);
    }
    return { ok, lines, taken: data.at, profiles: data.tables.profiles.length, restored: n };
  } catch (e) {
    // the text of a database error can hold a row: show only its code
    throw new Failed(`The restore stopped (${e.code || e.name}). The file opened, but do not count it as a proven backup.`);
  } finally {
    await d.db.close();
  }
}
function askHidden(label) {
  return new Promise((done, fail) => {
    const s = process.stdin;
    if (!s.isTTY) return fail(new Failed('Run this in a terminal window'));
    process.stdout.write(label);
    let text = '';
    s.setRawMode(true).setEncoding('utf8').resume();
    const on = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\u0003') process.exit(1);
        if (ch === '\r' || ch === '\n') {
          s.off('data', on).setRawMode(false).pause();
          process.stdout.write('\n');
          return done(text.trim());
        }
        text = ch === '\b' || ch === '\u007f' ? text.slice(0, -1) : text + ch;
      }
    };
    s.on('data', on);
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (!process.argv[2]) throw new Failed('Use: npm run accounts:verify -- <file.enc>');
    const file = fs.readFileSync(process.argv[2]);
    const pass = await askHidden('Password of the backup file (hidden): ');
    let data;
    try { data = unlock(file, pass); } catch { throw new Failed('Wrong password, or the file is damaged'); }
    const v = await verify(data),
      { ok, lines } = v;
    if (ok) fs.writeFileSync(process.argv[2] + '.verified.json', receipt(file, v));
    console.log(lines.join('\n') + (ok ? '\nPROVEN: the file opens and restores in full' : '\nFAILED: do not rely on this file'));
    process.exitCode = ok ? 0 : 1;
  } catch (e) {
    console.error(e instanceof Failed ? e.message : `Stopped (${e.code || e.name})`);
    process.exitCode = 1;
  }
}
