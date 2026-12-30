// The gate of saved data (tests/compat/state.mjs) stops a version that would lose it: this source with one invented fault.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { stateProblems } from '../compat/state.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'neto-state-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const FILES = ['src/js/lib/store.js', 'src/js/lib/play.js', 'src/js/lib/sync.js', 'src/js/account/client.js', 'supabase/functions/admin/handler.js'];
let n = 0;
function broken(file, from, to) {
  const root = path.join(TMP, String(++n));
  for (const f of FILES) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (f === file) assert.ok(text.includes(from), from);
    fs.writeFileSync(path.join(root, f), f === file ? text.replace(from, to) : text);
  }
  return stateProblems(ROOT, root).join('\n');
}
test('this version next to itself is compatible', () => assert.deepEqual(stateProblems(ROOT), []));
const BAD = {
  'another storage name': ['src/js/account/client.js', "storageKey: 'neto-auth'", "storageKey: 'neto-auth2'", /"neto-auth" is now "neto-auth2"/],
  'another password beginning': ['src/js/account/client.js', "ACC_PASS = 'neto:'", "ACC_PASS = 'neto2:'", /signed out/],
  'another name for the saved progress': ['src/js/lib/store.js', "'neto-u-' + UID", "'neto-v-' + UID", /neto-u-/],
  'another data version': ['src/js/lib/store.js', 'SCHEMA = 2', 'SCHEMA = 3', /SCHEMA changed/],
  'a budget of a minor that is sent': ['src/js/lib/sync.js', "SYNC_MINOR = ['bud', ", 'SYNC_MINOR = [', /bud of a minor/],
  'points counted once': ['src/js/lib/sync.js', 'xp: mergeSum', 'xp: mergeMax', /points are lost/],
  'a lesson that is lost': ['src/js/lib/sync.js', "'done.*': mergeMax", "'done.*': (b, m, t) => (m && t ? 1 : undefined)", /lesson is lost/],
};
for (const [name, [file, from, to, re]] of Object.entries(BAD)) test(`stops: ${name}`, () => assert.match(broken(file, from, to), re));
