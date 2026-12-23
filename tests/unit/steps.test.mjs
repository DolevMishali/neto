// Unit tests for lesson steps (src/js/lib/steps.js): swipe direction and the order of the answers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const E = loadApp(['content/helpers.js', 'lib/steps.js'], ['swipeDir', 'mixOpts', 'isTF', 'Q', 'T', 'C']);
const seeded = (s) => () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;

describe('swipe', () => {
  it('left to right (English, Russian, Amharic): left goes on, right goes back', () => {
    assert.equal(E.swipeDir(-120, 5, false), 1);
    assert.equal(E.swipeDir(120, 5, false), -1);
  });
  it('right to left (Hebrew, Arabic): right goes on, left goes back', () => {
    assert.equal(E.swipeDir(120, 5, true), 1);
    assert.equal(E.swipeDir(-120, 5, true), -1);
  });
  it('a short move or a scroll is not a swipe', () => {
    for (const rtl of [true, false]) {
      assert.equal(E.swipeDir(40, 0, rtl), 0);
      assert.equal(E.swipeDir(80, 200, rtl), 0);
    }
  });
});

describe('answer order', () => {
  const q = E.Q('q', ['a', 'b', 'c'], 1, 'e');
  it('moves the answers and keeps track of the right one', () => {
    const at = [0, 0, 0];
    for (let i = 1; i <= 300; i++) {
      const s = E.mixOpts(q, seeded(i * 7919));
      assert.equal(s.o[s.a], 'b');
      assert.deepEqual([...s.o].sort(), ['a', 'b', 'c']);
      at[s.a]++;
    }
    for (const n of at) assert.ok(n > 60, `the right answer's place: ${at}`);
  });
  it('does not change the question in the lesson', () => {
    E.mixOpts(q, seeded(3));
    assert.deepEqual([...q.o], ['a', 'b', 'c']);
    assert.equal(q.a, 1);
  });
  it('leaves true/false questions and cards as they are', () => {
    const t = E.T('t', 0),
      c = E.C('h', 'b');
    assert.ok(E.isTF(t));
    assert.equal(E.mixOpts(t), t);
    assert.equal(E.mixOpts(c), c);
  });
  it('no lesson question points at an answer by its place', () => {
    const html = fs.readFileSync(path.resolve(import.meta.dirname, '..', '..', 'src', 'index.html'), 'utf8');
    const files = [...html.matchAll(/src="js\/(content\/[^"]+)"/g)].map((m) => m[1]);
    const { ALL } = loadApp(files, ['ALL']);
    const place = /(ה?תשובה|ה?אפשרות) ה?(ראשונה|שנייה|שלישית|אחרונה)|כל ה?(תשובות|אפשרויות)|הנ"ל/;
    for (const l of ALL)
      for (const s of l.steps.filter((x) => x.t === 'q'))
        for (const x of [s.q, s.e, ...s.o]) assert.ok(!place.test(x), `${l.id}: ${x}`);
  });
});
