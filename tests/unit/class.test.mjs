// Unit tests for class mode (src/js/class): the class and result codes, the units, teacher accounts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const C = loadApp(
  ['class/units.js', 'class/teachers.js'],
  [
    'CLS_UNITS',
    'CLS_PASS',
    'CLS_TESTQ',
    'classCode',
    'readClassCode',
    'resultCode',
    'readResultCode',
    'clsNorm',
    'clsShow',
    'clsResLine',
    'teacherLine',
    'teacherOk',
    'clsPassword',
    'TEACHERS',
  ],
  { crypto: globalThis.crypto, btoa, atob, TextEncoder },
);
const plain = (x) => JSON.parse(JSON.stringify(x));
const ids = C.CLS_UNITS.map((u) => u.id);

describe('class code', () => {
  it('carries the units and the class id', () => {
    const c = C.classCode(['money', 'safe'], 0xabcdef);
    assert.match(c, /^[A-HJ-NP-Z2-9]{8}$/);
    assert.deepEqual(plain(C.readClassCode(c)), { units: ['money', 'safe'], id: 0xabcdef });
  });
  it('round-trips every single unit and all units together', () => {
    for (const u of ids) assert.deepEqual(plain(C.readClassCode(C.classCode([u], 7)).units), [u]);
    assert.deepEqual(plain(C.readClassCode(C.classCode(ids, 0)).units), plain(ids));
  });
  it('accepts lower case, spaces and the dash the screen shows', () => {
    const c = C.classCode(['work'], 99);
    assert.equal(C.clsShow(c), c.slice(0, 4) + '-' + c.slice(4));
    assert.ok(C.readClassCode(C.clsNorm(' ' + C.clsShow(c).toLowerCase() + ' ')));
  });
  it('refuses a mistyped code', () => {
    const c = C.classCode(['money'], 4242),
      bad = c.slice(0, 3) + (c[3] === 'A' ? 'B' : 'A') + c.slice(4);
    assert.equal(C.readClassCode(bad), null);
    assert.equal(C.readClassCode(c.slice(0, 7)), null);
    assert.equal(C.readClassCode(''), null);
  });
  it('a result code is not a class code', () => {
    assert.equal(C.readClassCode(C.resultCode(5, 'money', 3, 80)), null);
  });
});

describe('result code', () => {
  it('carries the unit, lessons done and the test score', () => {
    const r = C.resultCode(0x5a17c3, 'save', 9, 85);
    assert.deepEqual(plain(C.readResultCode(r, 0x5a17c3)), { unit: 'save', done: 9, score: 85 });
  });
  it('no test yet reads as score null; 0 and 100 survive', () => {
    assert.equal(C.readResultCode(C.resultCode(1, 'work', 2, null), 1).score, null);
    assert.equal(C.readResultCode(C.resultCode(1, 'work', 2, 0), 1).score, 0);
    assert.equal(C.readResultCode(C.resultCode(1, 'work', 12, 100), 1).score, 100);
  });
  it('a code from another class is marked as such', () => {
    const r = C.resultCode(111, 'money', 3, 70);
    assert.deepEqual(plain(C.readResultCode(r, 222)), { other: true });
  });
  it('refuses a mistyped code and a class code', () => {
    const r = C.resultCode(3, 'safe', 4, 60);
    assert.equal(C.readResultCode(r.slice(1) + r[0], 3), null);
    assert.equal(C.readResultCode(C.classCode(['safe'], 3), 3), null);
  });
});

describe('units', () => {
  it('five units with unique ids and lessons', () => {
    assert.equal(C.CLS_UNITS.length, 5);
    assert.equal(new Set(ids).size, 5);
    const all = C.CLS_UNITS.flatMap((u) => u.ls);
    assert.equal(new Set(all).size, all.length);
  });
  it('every lesson exists, and each unit has enough questions for a test', () => {
    const html = fs.readFileSync(path.resolve(import.meta.dirname, '..', '..', 'src', 'index.html'), 'utf8');
    const files = [...html.matchAll(/src="js\/(content\/[^"]+)"/g)]
      .map((m) => m[1])
      .filter((f) => !f.includes('reels'));
    const { ALL } = loadApp(files, ['ALL']);
    const byId = new Map(ALL.map((l) => [l.id, l]));
    for (const u of C.CLS_UNITS) {
      for (const id of u.ls) assert.ok(byId.has(id), `${u.id}: ${id}`);
      const qs = u.ls.flatMap((id) => byId.get(id).steps.filter((s) => s.t === 'q'));
      assert.ok(qs.length >= 2 * C.CLS_TESTQ, `${u.id}: ${qs.length} questions`);
    }
  });
  it('pass mark is 70%', () => assert.equal(C.CLS_PASS, 70));
});

describe('teacher accounts', () => {
  it('the account list holds no passwords: only [user, salt, hash]', () => {
    for (const t of C.TEACHERS) {
      assert.equal(t.length, 3);
      assert.match(t[0], /^[a-z0-9._-]{3,24}$/);
      assert.match(t[1], /^[A-Za-z0-9+/]{16}$/);
      assert.match(t[2], /^[A-Za-z0-9+/]{43}=$/);
    }
  });
  it('each user name in the account list appears once', () => {
    const names = C.TEACHERS.map((t) => t[0]);
    assert.equal(new Set(names).size, names.length);
  });
  it('a line made by the tool lets that user in, and nobody else', async () => {
    const row = JSON.parse(await C.teacherLine('Teacher.One', 'correct-horse-9'));
    assert.equal(row[0], 'teacher.one');
    assert.ok(!JSON.stringify(row).includes('correct-horse-9'));
    assert.equal(await C.teacherOk('teacher.one', 'correct-horse-9', [row]), true);
    assert.equal(await C.teacherOk(' TEACHER.ONE ', 'correct-horse-9', [row]), true);
    assert.equal(await C.teacherOk('teacher.one', 'correct-horse-8', [row]), false);
    assert.equal(await C.teacherOk('teacher.two', 'correct-horse-9', [row]), false);
    assert.equal(await C.teacherOk('teacher.one', '', [row]), false);
  });
  it('generated passwords are 12 characters', () => {
    assert.match(C.clsPassword(), /^[A-Za-z0-9]{12}$/);
  });
});

describe('pasted result lines (teacher page)', () => {
  it('reads "nickname code" and "code nickname", with or without a dash', () => {
    assert.deepEqual({ ...C.clsResLine('  נועה  ABCD-EFGH ') }, { n: 'נועה', c: 'ABCD-EFGH' });
    assert.deepEqual({ ...C.clsResLine('Dana K, abcdefgh') }, { n: 'Dana K', c: 'abcdefgh' });
    assert.deepEqual({ ...C.clsResLine('ABCD EFGH\tOmer') }, { n: 'Omer', c: 'ABCD EFGH' });
  });
  it('skips empty lines and leaves no nickname when there is only a code', () => {
    assert.equal(C.clsResLine('   '), null);
    assert.equal(C.clsResLine('ABCDEFGH').n, '');
  });
});
