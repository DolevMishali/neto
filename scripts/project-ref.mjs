// The project ref of a target in accounts.json, for the Supabase CLI. Stops if the two targets are one project.
//   node scripts/project-ref.mjs <staging|production>
import fs from 'node:fs';
import { refOf } from './db-history.mjs';

const conf = JSON.parse(fs.readFileSync(new URL('../accounts.json', import.meta.url), 'utf8')),
  target = process.argv[2],
  ref = ['staging', 'production'].includes(target) && refOf(conf[target].url);
if (!ref || conf.staging.url === conf.production.url) {
  console.error(`::error::accounts.json has no project of its own for "${target}"`);
  process.exit(1);
}
console.log(ref);
