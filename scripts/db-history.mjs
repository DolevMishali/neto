// Which migrations a Supabase project has, by its own history, against the files here. Reads only.
//   node scripts/db-history.mjs <staging|production>           lists what would run; exit 1 if the history does not fit
//   node scripts/db-history.mjs <staging|production> --done    exit 1 unless every file has run
// Needs SUPABASE_ACCESS_TOKEN: a token for this one project (Migrations: read).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const refOf = (url) => url?.match(/^https:\/\/([a-z]{20})\.supabase\.co$/)?.[1];
// what is still to run. The project's history must be the beginning of the files: no unknown one, none skipped
export function pending(files, versions) {
  const mine = files.map((f) => f.split('_')[0]),
    has = [...versions].map(String).sort(),
    unknown = has.filter((v) => !mine.includes(v));
  if (unknown.length) throw new Error(`The database has migrations that are not in this version: ${unknown.join(', ')}`);
  const rest = files.filter((_, i) => !has.includes(mine[i]));
  if (rest.length && files.indexOf(rest[0]) !== has.length) throw new Error(`${rest[0]} comes before one that has already run`);
  return rest;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.dirname(import.meta.dirname),
    [target, done] = process.argv.slice(2);
  try {
    const ref = refOf(JSON.parse(fs.readFileSync(path.join(root, 'accounts.json'), 'utf8'))[target]?.url);
    if (!ref) throw new Error(`accounts.json has no project for "${target}"`);
    const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/migrations`, { headers: { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}` } });
    if (!r.ok) throw new Error(`Supabase did not give the history (HTTP ${r.status}): is SUPABASE_ACCESS_TOKEN right for this project?`);
    const files = fs.readdirSync(path.join(root, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort(),
      rest = pending(files, (await r.json()).map((m) => m.version));
    console.log(rest.length ? `to run: ${rest.join(', ')}` : 'the database is up to date');
    if (done && rest.length) throw new Error('Not every migration ran');
  } catch (e) {
    console.error(`::error::${e.message}`);
    process.exitCode = 1;
  }
}
