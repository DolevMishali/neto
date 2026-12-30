// Before publishing the pilot: does dist-accounts/ hold everything the live site needs, for the right project?
// A publish replaces the whole site, so a file that is missing here disappears there. Reads files only.
import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(import.meta.dirname);
const dist = path.join(root, 'dist-accounts');
const read = (f) => fs.readFileSync(path.join(dist, f), 'utf8');
const NEEDED = ['index.html', 'app.js', '_headers', 'config.js', 'admin.html', 'admin.css', 'admin.js', 'recovery.html',
  'recovery.js', 'styles.css', 'fonts.css', 'vendor/supabase.js', 'vendor/pdfjs', 'fonts', 'reels',
  ...['he', 'en', 'ar', 'ru', 'am'].map((l) => `lang/${l}.js`)];

const bad = NEEDED.filter((f) => !fs.existsSync(path.join(dist, f))).map((f) => 'missing: ' + f);
if (!bad.length) {
  const { url } = JSON.parse(fs.readFileSync(path.join(root, 'accounts.json'), 'utf8'));
  for (const f of ['index.html', 'config.js', '_headers'])
    if (!read(f).includes(url)) bad.push(`${f} is not built for the project in accounts.json (a test build?)`);
  const stamp = read('index.html').match(/BUILD='(\w+)'/)?.[1];
  for (const f of NEEDED.filter((x) => x === 'app.js' || x.startsWith('lang/')))
    if (!stamp || !read(f).slice(0, 200).includes(stamp)) bad.push(f + ' is from another build');
  // users stay signed in and keep their progress only while these names stay the same
  for (const name of ["'neto-auth'", "'neto-u-'", "'neto-m-'", "'neto-dev'"])
    if (!read('app.js').includes(name)) bad.push(`app.js no longer uses the storage key ${name}: users would be signed out`);
  const { name } = JSON.parse(fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  if (name !== 'neto-pilot') bad.push('wrangler.jsonc: another name is another address, where nobody is signed in');
  if (!bad.length) console.log('pilot build ready:', stamp);
}
for (const b of bad) console.error('FAIL', b);
process.exitCode = bad.length ? 1 : 0;
