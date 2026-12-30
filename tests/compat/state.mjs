// What is saved on a phone and in an account, between the live version and this one, in both directions (an upgrade, and
// going back or two devices of different versions). Pure: the scripts of both versions side by side, made-up progress.
//   node tests/compat/state.mjs <folder of the live version>     exit 1 = not compatible
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { pathToFileURL } from 'node:url';
import { GOOD } from '../fixtures/state.mjs';
import { loadApp } from '../unit/load.mjs';
import { clientOf } from './schema.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const plain = (x) => JSON.parse(JSON.stringify(x));
const has = (o, k) => Object.hasOwn(o, k);
function version(root) {
  const files = ['lib/store.js', 'lib/play.js', 'lib/sync.js'].filter((f) => fs.existsSync(path.join(root, 'src/js', f)));
  const ctx = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, window: { name: '' }, document: { addEventListener() {} }, addEventListener() {}, setTimeout, clearTimeout };
  return loadApp(files, ['S_SHAPE', 'SCHEMA', 'sanitize', 'mergeState', 'syncPart', 'SYNC_MINOR', 'SYNC_DEVICE'], ctx, root);
}
// names that find a person's account and data again: another one signs people out or leaves their data behind
const NAMES = [
  ['src/js/account/client.js', "ACC_DOMAIN = '([^']+)'"],
  ['src/js/account/client.js', "ACC_PASS = '([^']+)'"],
  ['src/js/account/client.js', "metaKey = \\(uid\\) => '([^']+)'"],
  ['src/js/account/client.js', "storageKey: '([^']+)'"],
  ['src/js/lib/store.js', "DEV_KEY = '([^']+)'"],
  ['src/js/lib/store.js', "'(neto-u-)' \\+ UID"],
  ['supabase/functions/admin/handler.js', "DOMAIN = '([^']+)'"],
  ['supabase/functions/admin/handler.js', "PASS = '([^']+)'"],
];
const nameOf = (root, [f, re]) => {
  const p = path.join(root, f);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').match(new RegExp(re))?.[1] : undefined;
};
function random(seed) {
  let s = seed;
  return (n) => (s = (s * 1103515245 + 12345) % 2147483648) % n;
}
// one device goes on from `base` for a while without a connection; only what a person can do, so nothing is taken away
function goOn(base, dice, who) {
  const s = plain(base);
  for (let i = dice(4); i >= 0; i--) {
    const id = `${who}${dice(6)}-0`;
    s.xp += has(s.done, id) ? 3 : 10;
    s.done[id] = Math.max(s.done[id] || 0, 50 + dice(51));
  }
  if (dice(2)) s.opens += 1 + dice(3);
  if (dice(2)) s.bud = { inc: String(dice(9000)), v: {} };
  if (dice(2)) s[`later_${who}`] = { n: dice(9) }; // a key of a version to come
  return s;
}
export function stateProblems(liveRoot, newRoot = ROOT, rounds = 300) {
  const bad = new Set(),
    say = (x) => void bad.add(x);
  for (const n of NAMES) {
    const [a, b] = [liveRoot, newRoot].map((r) => nameOf(r, n));
    if (!a || a !== b) say(`${n[0]}: the name "${a}" is now "${b}": people would be signed out or not find their data`);
  }
  const was = version(liveRoot),
    now = version(newRoot);
  if (now.SCHEMA !== was.SCHEMA) say('SCHEMA changed: the live version could not read the data any more');
  for (const k of Object.keys(was.S_SHAPE)) {
    if (!has(GOOD, k)) say(`tests/fixtures/state.mjs has no ${k}, so nothing says that it is kept`);
    if (!has(now.S_SHAPE, k)) say(`the check of ${k} is gone from S_SHAPE`);
  }
  for (const k of was.SYNC_MINOR) if (!now.SYNC_MINOR.includes(k)) say(`${k} of a minor would leave the device`);
  // both read what the other wrote, whole
  for (const [who, v] of [['this version', now], ['the live version (after going back)', was]]) {
    const r = v.sanitize({ ...plain(GOOD), someday: { a: 1 } });
    if (r.bad.length || !same(plain(r.out), { ...plain(GOOD), someday: { a: 1 } })) say(`${who} drops or changes saved data: ${r.bad.join(', ') || 'a value'}`);
  }
  // two devices that both went on without a connection, joined by either version
  const dice = random(7);
  for (let i = 0; i < rounds; i++) {
    const base = plain(GOOD),
      a = goOn(base, dice, 'a'),
      b = goOn(base, dice, dice(3) ? 'b' : 'a');
    for (const [who, v] of [['this version', now], ['the live version', was]]) {
      const m = plain(v.mergeState(base, a, b));
      for (const x of [a, b]) {
        if (Object.keys(x.done).some((k) => !(m.done?.[k] >= x.done[k]))) say(`${who}: a lesson is lost when two devices meet`);
        if (Object.keys(x).some((k) => k.startsWith('later_') && !has(m, k))) say(`${who}: data of a later version is lost when two devices meet`);
        if (Object.keys(x.gm.k).some((k) => !(m.gm?.k?.[k] >= x.gm.k[k]))) say(`${who}: a coin is lost when two devices meet`);
      }
      // the version of 27.12.2026 (no number) counts some points wrong; the server no longer takes its saves
      // (one lesson done twice with the very same result, and nothing else, is one state and counts once)
      if ((v === now || clientOf(liveRoot)) && m.xp !== (same(a, b) ? a.xp : a.xp + b.xp - base.xp)) say(`${who}: points are lost or counted twice when two devices meet`);
    }
  }
  return [...bad];
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bad = stateProblems(path.resolve(process.argv[2] || ''));
  bad.forEach((x) => console.log('NOT COMPATIBLE', x));
  console.log(bad.length ? `${bad.length} problems` : 'saved data is kept in both directions');
  process.exitCode = bad.length ? 1 : 0;
}
