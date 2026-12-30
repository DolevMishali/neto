// Merging two copies of a state (src/js/lib/sync.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadApp } from './load.mjs';

const { holds, mergeState, same, syncBase, syncJoin, syncPart, syncStamp } = loadApp(['lib/store.js', 'lib/play.js', 'lib/sync.js'], ['holds', 'mergeState', 'same', 'syncBase', 'syncJoin', 'syncPart', 'syncStamp'], {
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  window: { name: '' },
  document: { addEventListener() {} },
  addEventListener() {},
  setTimeout,
  clearTimeout,
});
const plain = (x) => JSON.parse(JSON.stringify(x));
const merge = (b, m, t) => plain(mergeState(b, m, t));
const BASE = { done: { a: 80 }, xp: 10, opens: 4, streak: 1, last: '2027-01-01', days: ['2027-01-01'], miss: { q1: 1 }, big: false };

test('only one side changed: that side is taken whole', () => {
  const other = { ...BASE, xp: 20, done: { a: 80, b: 100 } };
  assert.deepEqual(merge(BASE, BASE, other), other);
  assert.deepEqual(merge(BASE, other, BASE), other);
  assert.deepEqual(merge(BASE, other, { ...other }), other);
});

test('two devices, two lessons: both stay, and the points add up', () => {
  const mine = { ...BASE, done: { a: 80, b: 100 }, xp: 20, opens: 5, days: ['2027-01-01', '2027-01-03'], last: '2027-01-03', streak: 1 };
  const theirs = { ...BASE, done: { a: 90, c: 60 }, xp: 25, opens: 6, days: ['2027-01-01', '2027-01-02'], last: '2027-01-02', streak: 2 };
  assert.deepEqual(merge(BASE, mine, theirs), {
    ...BASE, done: { a: 90, b: 100, c: 60 }, xp: 35, opens: 7, days: ['2027-01-01', '2027-01-02', '2027-01-03'], last: '2027-01-03', streak: 2,
  });
});

test('two devices that earned the same number of points: both count', () => {
  const r = merge(BASE, { ...BASE, xp: 15, done: { a: 80, b: 1 } }, { ...BASE, xp: 15, done: { a: 80, c: 1 } });
  assert.deepEqual([r.xp, r.done], [20, { a: 80, b: 1, c: 1 }]);
});

test('a save that arrived but was not answered is not counted twice', () => {
  const base = { ...BASE, sv: { other: 5 } }, sent = syncStamp({ ...BASE, xp: 15 }, base.sv, 'me', 100);
  assert.deepEqual(plain(sent.sv), { me: 100, other: 5 });
  const m = { base, sent, dev: 'me' }, now = { ...BASE, xp: 18, opens: 5 };
  assert.deepEqual(plain(syncJoin(m, now, plain(sent))), now);
  // another device saved on top of it
  assert.deepEqual(plain(syncJoin(m, now, { ...plain(sent), xp: 25, done: { a: 80, z: 9 }, sv: { me: 100, other: 200 } })), { ...now, xp: 28, done: { a: 80, z: 9 } });
  // it never arrived, and another device saved: both count
  assert.equal(syncJoin(m, now, { ...base, xp: 25, sv: { other: 200 } }).xp, 33);
  assert.equal(syncBase({ base: BASE }, sent), BASE);
});

test('the mark of a save: newer each time, a few devices, never part of the state', () => {
  assert.equal(syncStamp({}, { me: 100 }, 'me', 50).sv.me, 101);
  const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['d' + i, i]));
  const { sv } = syncStamp({}, many, 'me', 1000);
  assert.ok(Object.keys(sv).length === 20 && sv.me === 1000 && sv.d39 === 39 && !('d0' in sv));
  assert.deepEqual(plain(syncPart({ xp: 1, sv: { me: 1 } })), { xp: 1 });
  assert.deepEqual(plain(syncPart({ xp: 1, sv: { me: 1 } }, true)), {});
});

test('a mistake fixed on one device does not come back from the other', () => {
  assert.deepEqual(merge(BASE, { ...BASE, miss: {} }, { ...BASE, miss: { q1: 1, q2: 1 } }).miss, { q2: 1 });
});

test('a reset removes what was known, and keeps what the other device did since', () => {
  const reset = { ...BASE, done: {}, xp: 0, days: [], miss: {} };
  assert.deepEqual(merge(BASE, reset, BASE), reset);
  const r = merge(BASE, reset, { ...BASE, done: { a: 80, n: 70 }, xp: 17 });
  assert.deepEqual([r.done, r.xp, r.days], [{ n: 70 }, 7, []]);
});

test('a choice changed on both: this device wins', () => {
  assert.equal(merge({ age: 30 }, { age: 31 }, { age: 32 }).age, 31);
  assert.deepEqual(merge({ status: ['emp'] }, { status: ['self'] }, { status: ['student'] }).status, ['self']);
});

test('topic tests and achievements: the best result and the first date', () => {
  const m = { ut: { t: { best: 70, tries: 2, pass: '2027-01-05' } }, ach: { first: '2027-01-02' } };
  const t = { ut: { t: { best: 90, tries: 1, pass: '2027-01-03' } }, ach: { first: '2027-01-04' } };
  assert.deepEqual(merge({}, m, t), { ut: { t: { best: 90, tries: 2, pass: '2027-01-03' } }, ach: { first: '2027-01-02' } });
  assert.equal(merge({}, { ut: { t: { pass: null } } }, { ut: { t: { pass: '2027-01-03' } } }).ut.t.pass, '2027-01-03');
});

test('without a common base nothing is lost or counted twice', () => {
  assert.deepEqual(merge(undefined, { done: { a: 1 }, xp: 50 }, { done: { b: 1 }, xp: 80 }), { done: { a: 1, b: 1 }, xp: 80 });
});

const GM = { r: 5, v: 2, run: 1, w: 3, at: 100, k: { 'work:p0': 1, 'work:p1': 1 }, kd: { 'work:p0': '2027-01-01', 'work:p1': '2027-01-01' }, miss: { 'home:s1': 1 }, pd: '2027-01-01', pm: 1, best: 3 };

test('games on two devices: every coin and star stays, with its own date', () => {
  const mine = { ...GM, r: 6, w: 4, run: 2, at: 200, k: { ...GM.k, 'work:p2': 1 }, kd: { ...GM.kd, 'work:p2': '2027-01-02' }, pd: '2027-01-02', pm: 1 };
  const theirs = { ...GM, r: 7, w: 5, v: 3, run: 0, at: 300, k: { ...GM.k, 'work:p0': 2, 'home:p0': 1 }, kd: { ...GM.kd, 'work:p0': '2027-01-02', 'home:p0': '2027-01-02' }, miss: {}, pd: '2027-01-02', pm: 4, best: 8 };
  const want = {
    r: 8, v: 3, run: 0, w: 6, at: 300, best: 8, pd: '2027-01-02', pm: 5, miss: {},
    k: { 'work:p0': 2, 'work:p1': 1, 'work:p2': 1, 'home:p0': 1 },
    kd: { 'work:p0': '2027-01-02', 'work:p1': '2027-01-01', 'work:p2': '2027-01-02', 'home:p0': '2027-01-02' },
  };
  assert.deepEqual(merge({ gm: GM }, { gm: mine }, { gm: theirs }).gm, want);
  assert.deepEqual(merge({ gm: GM }, { gm: theirs }, { gm: mine }).gm, want); // whichever device merges
});

test('a star against a new plain coin, without a common base: the star and its date', () => {
  const one = (n, day) => ({ gm: { ...GM, k: { a: n }, kd: { a: day } } });
  for (const [m, t] of [[one(1, '2027-01-05'), one(2, '2027-01-03')], [one(2, '2027-01-03'), one(1, '2027-01-01')]]) {
    const { k, kd } = merge({}, m, t).gm;
    assert.deepEqual([k, kd], [{ a: 2 }, { a: '2027-01-03' }]);
  }
  assert.deepEqual(merge({}, one(1, '2027-01-05'), one(1, '2027-01-03')).gm.kd, { a: '2027-01-03' });
});

test('a first game on one device only, and a reset against a game on the other', () => {
  assert.deepEqual(merge(BASE, { ...BASE, gm: GM }, { ...BASE, xp: 20 }).gm, GM); // state saved before the games existed
  assert.deepEqual(merge(BASE, { ...BASE, xp: 20 }, { ...BASE, gm: GM }).gm, GM);
  const later = { ...GM, r: 6, k: { ...GM.k, n: 1 }, kd: { ...GM.kd, n: '2027-01-02' } };
  for (const [m, t] of [[{}, { gm: later }], [{ gm: later }, {}]]) {
    const g = merge({ gm: GM }, m, t).gm;
    assert.deepEqual([g.k, g.kd, g.r], [{ n: 1 }, { n: '2027-01-02' }, 1]);
  }
  assert.equal(merge({ gm: GM }, {}, { gm: GM }).gm, undefined);
});

test('damaged game data does not stop a merge', () => {
  assert.deepEqual(merge({}, { gm: { ...GM, k: 7, kd: null } }, { gm: GM }).gm.k, GM.k);
  assert.deepEqual(merge({}, { gm: 'x' }, { gm: GM }).gm.k, GM.k);
});

test('names of object members are ordinary keys', () => {
  const t = JSON.parse('{"done":{"constructor":5,"__proto__":7}}');
  const r = mergeState({ done: {} }, { done: { a: 1 } }, t);
  assert.equal(JSON.stringify(r), '{"done":{"a":1,"constructor":5,"__proto__":7}}');
});

test('what is sent: never language, theme, class mode, the budget or answers in tools', () => {
  const s = { xp: 1, lang: 'he', theme: 'dark', cls: {}, bud: {}, mq: [], rg: undefined };
  assert.deepEqual(plain(syncPart(s)), { xp: 1 });
  assert.deepEqual(Object.keys(syncPart(s, true)).sort(), ['bud', 'cls', 'lang', 'mq', 'theme']);
});

test('same() ignores the order of keys but not of lists', () => {
  assert.ok(same({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 }));
  for (const [a, b] of [[[1, 2], [2, 1]], [{}, []], [{ a: undefined }, { b: 1 }], [null, {}], [1, '1']]) assert.ok(!same(a, b));
});

test('an empty record, as opening a tool leaves it, is not something a person entered', () => {
  for (const v of [undefined, {}, [], { inc: '', v: {} }, [false, false], { 2024: { e: 0, r: [], g: {} } }]) assert.equal(holds(v), false, JSON.stringify(v));
  for (const v of [{ inc: '1', v: {} }, [false, true], ['baby'], { 2024: { e: 1 } }]) assert.equal(holds(v), true, JSON.stringify(v));
});
