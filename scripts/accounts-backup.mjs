// Locked backup of the accounts project to this computer, and restoring it into an empty project.
//   npm run accounts:backup                 -> <home>/neto-backups/neto-<date>.enc
//   npm run accounts:restore -- <file>
// Asks for the project's secret key and for the backup's password without showing them. Neither is saved.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dump, lock, restore, unlock } from './lib-backup.mjs';

const PASS = 'neto:'; // the fixed beginning of every user's password (supabase/functions/admin/handler.js)

function ask(label, hidden) {
  return new Promise((done, fail) => {
    if (!process.stdin.isTTY) return fail(new Error('Run this in a terminal window'));
    process.stdout.write(label);
    let text = '';
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    const on = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\u0003') process.exit(1);
        if (ch === '\r' || ch === '\n') {
          process.stdin.off('data', on);
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdout.write('\n');
          return done(text.trim());
        }
        if (ch === '\b' || ch === '\u007f') text = text.slice(0, -1);
        else {
          text += ch;
          if (!hidden) process.stdout.write(ch);
        }
      }
    };
    process.stdin.on('data', on);
  });
}
const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};
const PAGE = 500;
function connect(url, key) {
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const order = { features: 'key', audit_log: 'id' };
  return {
    async rows(t) {
      const all = [];
      for (;;) {
        let q = sb.from(t).select('*').order(order[t] || 'user_id');
        if (t === 'daily_usage') q = q.order('day');
        if (t === 'user_features') q = q.order('key');
        const page = must(await q.range(all.length, all.length + PAGE - 1));
        all.push(...page);
        if (page.length < PAGE) return all;
      }
    },
    async upsert(t, rows) {
      for (let i = 0; i < rows.length; i += PAGE) must(await sb.from(t).upsert(rows.slice(i, i + PAGE)));
    },
    clear: async (t, ids) => void (ids.length && must(await sb.from(t).delete().in('user_id', ids))),
    async users() {
      const all = [];
      for (let page = 1; ; page++) {
        const { users } = must(await sb.auth.admin.listUsers({ page, perPage: PAGE }));
        all.push(...users.map((u) => ({ id: u.id, email: u.email })));
        if (users.length < PAGE) return all;
      }
    },
    createUser: async ({ email, password }) =>
      must(await sb.auth.admin.createUser({ email, password: PASS + password, email_confirm: true })).user.id,
  };
}

async function main([what, file]) {
  if (what !== 'backup' && !(what === 'restore' && file)) throw new Error('Use: backup, or restore <file>');
  const conf = JSON.parse(fs.readFileSync(new URL('../accounts.json', import.meta.url), 'utf8')).production;
  // a restore has no default: it must never land in the live project by pressing Enter
  const url = await ask(what === 'restore' ? 'Project address to restore into: ' : `Project address${conf.url && ` [${conf.url}]`}: `) || (what === 'backup' && conf.url);
  if (!/^https:\/\/[a-z0-9.-]+$/.test(url || '')) throw new Error('The address looks like https://<project>.supabase.co');
  const db = connect(url, await ask('Secret key of the project (hidden): ', true));
  const pass = await ask('Password of the backup file (hidden, keep it in your password manager): ', true);
  if (what === 'restore') {
    const data = unlock(fs.readFileSync(file), pass);
    const n = await restore(db, data, await ask('Sign-in password for the restored users (at least 5): '));
    return console.log(`Restored ${n} users.`);
  }
  if (pass.length < 10) throw new Error('Choose a backup password of at least 10 characters');
  const data = await dump(db);
  const dir = path.join(os.homedir(), 'neto-backups');
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `neto-${data.at.slice(0, 16).replace(':', '')}.enc`);
  fs.writeFileSync(out, lock(data, pass), { flag: 'wx' });
  unlock(fs.readFileSync(out), pass); // it can be opened
  console.log(`Saved ${data.tables.profiles.length} accounts to ${out}`);
}
main(process.argv.slice(2)).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
