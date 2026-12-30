// Before publishing: does dist-accounts/ hold everything the site needs, for the right project, and nothing it must not hold?
// A publish replaces the whole site, so a file that is missing here disappears there. Reads files only.
//   node scripts/check-pilot.mjs <production|staging> [folder of the version]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const NEEDED = ['index.html', 'app.js', '_headers', 'version.json', 'config.js', 'admin.html', 'admin.css', 'admin.js', 'recovery.html',
  'recovery.js', 'styles.css', 'fonts.css', 'vendor/supabase.js', 'vendor/pdfjs', 'fonts', 'reels',
  ...['he', 'en', 'ar', 'ru', 'am'].map((l) => `lang/${l}.js`)];
const MAX = 25 * 1024 * 1024; // Cloudflare refuses a bigger file
const MAX_FILES = 20000;
// users stay signed in and keep their progress only while these names stay the same
const NAMES = ["'neto-session'", "'neto-u-'", "'neto-m-'", "'neto-dev'"];
const SECRET = /sb_secret_[\w-]{10}|sbp_\w{20}|service_role"|-----BEGIN [A-Z ]*PRIVATE KEY/;

export function problems(root, target) {
  const dist = path.join(root, 'dist-accounts'),
    read = (f) => fs.readFileSync(path.join(dist, f), 'utf8'),
    bad = NEEDED.filter((f) => !fs.existsSync(path.join(dist, f))).map((f) => 'missing: ' + f);
  if (bad.length) return bad;
  const all = JSON.parse(fs.readFileSync(path.join(root, 'accounts.json'), 'utf8')),
    { url } = all[target] ?? {},
    other = all[target === 'production' ? 'staging' : 'production']?.url;
  if (!/^https:\/\/[a-z]{20}\.supabase\.co$/.test(url || '')) return [`accounts.json has no project for "${target}"`];
  if (url === other) bad.push('accounts.json: staging and production are the same project');
  for (const f of ['index.html', 'config.js', '_headers']) {
    if (!read(f).includes(url)) bad.push(`${f} is not built for the ${target} project`);
    if (other && read(f).includes(other)) bad.push(`${f} names the project of the other site`);
  }
  const stamp = read('index.html').match(/BUILD='(\w+)'/)?.[1],
    v = JSON.parse(read('version.json'));
  for (const f of NEEDED.filter((x) => x === 'app.js' || x.startsWith('lang/')))
    if (!stamp || !read(f).slice(0, 200).includes(stamp)) bad.push(f + ' is from another build');
  if (v.build !== stamp || v.target !== target) bad.push('version.json is of another build');
  if (!v.sha || v.version.endsWith('-local')) bad.push('built from files that are not committed');
  for (const name of NAMES) if (!read('app.js').includes(name)) bad.push(`app.js no longer uses the storage key ${name}: users would be signed out`);
  const { name } = JSON.parse(fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  if (name !== 'neto-pilot') bad.push('wrangler.jsonc: another name is another address, where nobody is signed in');
  const files = fs.readdirSync(dist, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  if (files.length > MAX_FILES) bad.push(`${files.length} files: Cloudflare takes ${MAX_FILES}`);
  for (const f of files) {
    const p = path.join(f.parentPath, f.name),
      rel = path.relative(dist, p),
      { size } = fs.statSync(p);
    if (size > MAX) bad.push(`${rel} is ${(size / 1048576).toFixed(1)} MiB: Cloudflare takes up to 25`);
    else if (/\.(js|html|css|json|txt)$|^_/.test(f.name) && SECRET.test(fs.readFileSync(p, 'utf8'))) bad.push(`${rel} holds what looks like a secret key`);
  }
  return bad;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = process.argv[2] || 'production',
    root = path.resolve(process.argv[3] || path.dirname(import.meta.dirname)),
    bad = problems(root, target);
  for (const b of bad) console.error('FAIL', b);
  if (!bad.length) console.log(`ready for ${target}:`, JSON.parse(fs.readFileSync(path.join(root, 'dist-accounts/version.json'), 'utf8')).version);
  process.exitCode = bad.length ? 1 : 0;
}
