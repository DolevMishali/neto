// Unit tests for the recommended path and age fit (src/js/lib/path.js) and search (src/js/lib/find.js),
// on the real lesson content.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const topics = fs
  .readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8')
  .match(/js\/content\/topics\/[\w-]+\.js/g)
  .map((f) => f.slice(3));
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const A = loadApp(
  [
    'content/helpers.js',
    'content/categories.js',
    ...topics,
    'content/order.js',
    'lib/path.js',
    'lib/find.js',
  ],
  [
    'TOPICS',
    'CATS',
    'ALL',
    'PATH_N',
    'fitsAge',
    'topicFits',
    'pathFor',
    'pathGrow',
    'pathNext',
    'fold',
    'findWords',
    'findRank',
    'findSnip',
    'lessonText',
  ],
  { esc },
);
const teen = A.CATS.find((c) => c.id === 'teen').topics;

describe('age fit', () => {
  it('a lesson with no range fits; with no age set, only teen-only lessons do not', () => {
    assert.equal(A.fitsAge({}, 40), true);
    assert.equal(A.fitsAge({}, 0), true);
    assert.equal(A.fitsAge({ age: [13, 18] }, 0), false);
    assert.equal(A.fitsAge({ age: [16, 30] }, 0), true);
    assert.equal(A.fitsAge({ age: [18, 99] }, 0), true);
  });
  it('the range is inclusive at both ends', () => {
    const l = { age: [14, 18] };
    assert.equal(A.fitsAge(l, 13), false);
    assert.equal(A.fitsAge(l, 14), true);
    assert.equal(A.fitsAge(l, 18), true);
    assert.equal(A.fitsAge(l, 19), false);
  });
  it('teen-only topics leave an adult catalogue, and stay for a teen', () => {
    const only = teen.filter((t) => A.TOPICS[t].lessons.every((l) => l.age && l.age[1] < 30));
    assert.ok(only.length > 0);
    for (const t of only) {
      assert.equal(A.topicFits(t, 40), false, t);
      assert.ok(
        [13, 14, 15, 16, 17].some((a) => A.topicFits(t, a)),
        t,
      );
    }
  });
});

describe('path', () => {
  const cats = A.CATS;
  it('has PATH_N stages, recommended topics first, only lessons that fit', () => {
    const p = A.pathFor(30, ['tax', 'youth', 'rent1'], cats, {}, A.PATH_N);
    assert.equal(p.length, A.PATH_N);
    assert.equal(p[0].t, 'tax');
    assert.ok(!p.some((s) => s.t === 'youth'), 'a teen topic should not be on an adult path');
    for (const s of p) for (const l of s.ls) assert.ok(A.fitsAge(l, 30), l.id);
    assert.equal(new Set(p.map((s) => s.t)).size, p.length);
  });
  it('the next lesson is the first open lesson not done in the first stage not finished', () => {
    const p0 = A.pathFor(30, ['tax'], cats, {}, A.PATH_N);
    assert.equal(A.pathNext(p0, {}).id, p0[0].ls[0].id);
    const done = Object.fromEntries(p0[0].ls.map((l) => [l.id, 100]));
    const p1 = A.pathFor(30, ['tax'], cats, done, A.PATH_N);
    assert.equal(p1[0].d, p1[0].ls.length);
    assert.equal(A.pathNext(p1, done).topic, p1[1].t);
  });
  it('a lesson meant for another age does not hold back the lessons after it', () => {
    // bills: lesson 0 is from 18, lessons 1 and 2 from 16
    assert.equal(A.TOPICS.bills.lessons.map((l) => l.age[0]).join(), '18,16,16');
    const p = A.pathFor(16, ['bills'], cats, {}, A.PATH_N);
    assert.equal(p[0].t, 'bills');
    assert.equal(A.pathNext(p, {}, 16).id, 'bills-1');
    // for an adult the lessons still go in order
    assert.equal(A.pathNext(A.pathFor(30, ['bills'], cats, {}, A.PATH_N), {}, 30).id, 'bills-0');
  });
  it('grows by PATH_N stages once every stage is done', () => {
    const p0 = A.pathFor(30, [], cats, {}, A.PATH_N);
    const done = Object.fromEntries(p0.flatMap((s) => s.ls).map((l) => [l.id, 100]));
    assert.equal(A.pathGrow(30, [], cats, done).length, 2 * A.PATH_N);
  });
  it('has stages and a next lesson for any age from 12 to 110', () => {
    for (const age of [12, 15, 17, 18, 25, 40, 70, 110]) {
      const p = A.pathGrow(age, [], cats, {});
      assert.ok(p.length > 0, `age ${age}`);
      assert.ok(A.pathNext(p, {}), `age ${age}`);
    }
  });
});

const ids = (r) => r.map((x) => x.it.id).join();
describe('search', () => {
  it('fold drops niqqud, harakat, accents and case, and joins final letters and letter variants', () => {
    assert.equal(A.fold('שָׁלוֹם'), A.fold('שלומ'));
    assert.equal(A.fold('كتاب'), A.fold('كِتَابٌ'));
    assert.equal(A.fold('مدرسة'), A.fold('مدرسه'));
    assert.equal(A.fold('Ёлка'), 'елка');
    assert.equal(A.fold('<b>Tax</b>&nbsp;refund!'), 'tax refund');
  });
  it('tries a Hebrew word without its one-letter prefix', () => {
    assert.deepEqual(JSON.parse(JSON.stringify(A.findWords('המשכנתא'))), [['המשכנתא', 'משכנתא']]);
  });
  const items = [
    {
      id: 'a',
      f: [
        [A.fold('מחשבון משכנתא'), 10],
        [A.fold('כמה אפשר לקחת'), 2],
      ],
    },
    {
      id: 'b',
      f: [
        [A.fold('קניית דירה'), 10],
        [A.fold('על המשכנתא ועל הבנק'), 2],
      ],
    },
    {
      id: 'c',
      f: [
        [A.fold('שכירות'), 10],
        [A.fold('חוזה ופיקדון'), 2],
      ],
    },
  ];
  it('ranks a title match above a match in the text, and needs every word', () => {
    assert.equal(ids(A.findRank(items, 'משכנתא')), 'a,b');
    assert.equal(ids(A.findRank(items, 'משכנתא בנק')), 'b');
    assert.equal(ids(A.findRank(items, 'המשכנתא')), 'a,b');
    assert.equal(A.findRank(items, '  ').length, 0);
  });
  it('finds lessons by their text, without the quiz divider and true/false options', () => {
    const txt = A.ALL.map((l) => [l, A.fold(A.lessonText(l))]);
    assert.ok(txt.filter(([, t]) => t.includes(A.fold('נבדוק'))).length < A.ALL.length / 4);
    const hits = txt.filter(([, t]) => t.includes(A.fold('טופס 106')));
    assert.ok(hits.length > 0);
    const s = A.findSnip(A.lessonText(hits[0][0]), '106');
    assert.match(s, /<mark>[^<]*106/);
  });
});
