// Copy public/ (reel videos and posters) into dist/ next to the built index.html. Cross-platform.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const accounts = process.argv.includes('--accounts');
const dist = path.join(root, accounts ? 'dist-accounts' : 'dist');
fs.cpSync(path.join(root, 'public'), dist, { recursive: true });
if (accounts) {
  // the Supabase client is served with the app; package-lock.json pins the version and its hash
  const umd = path.join(root, 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js');
  fs.copyFileSync(umd, path.join(dist, 'vendor', 'supabase.js'));
  // the admin page and its password recovery: plain files, not part of the app (its config.js is written by i18n/build.py)
  for (const f of ['admin.html', 'admin.css', 'admin.js', 'recovery.html', 'recovery.js']) fs.copyFileSync(path.join(root, 'src', 'admin', f), path.join(dist, f));
  for (const f of ['styles.css', 'fonts.css']) fs.copyFileSync(path.join(root, 'src', f), path.join(dist, f));
}
console.log('dist ready:', path.join(dist, 'index.html'));
