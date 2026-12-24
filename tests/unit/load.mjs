// Load web-app script files (src/js/**) for unit tests. They are plain scripts that share one
// scope in the build (see i18n/srcload.py), so run them together in a fresh VM context and
// return the names asked for. Only files with no DOM access belong here.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

// files: paths under src/js, or { code } to run in between (for example, to change a figure before it is used).
// ctx: globals the files need besides the language built-ins (for example crypto, btoa).
export function loadApp(files, names, ctx = {}) {
  const code = files.map((f) => f.code ?? fs.readFileSync(path.join(ROOT, 'src', 'js', f), 'utf8')).join('\n');
  return vm.runInNewContext(`${code}\n;({${names.join(',')}})`, ctx, { filename: files.filter((f) => !f.code).join('+') });
}
