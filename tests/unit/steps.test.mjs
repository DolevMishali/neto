// Unit tests for lesson steps (src/js/lib/steps.js): swipe direction and the order of the answers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const E = loadApp(['content/helpers.js', 'lib/steps.js'], ['swipeDir', 'mixOpts', 'loopSteps', 'isTF', 'Q', 'T', 'C', 'QUIZ']);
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

describe('lesson order', () => {
  const lesson = {
    id: 'x-0',
    steps: [E.C('c0', ''), E.C('c1', ''), E.QUIZ(3), E.Q('q3', ['a', 'b'], 0, ''), E.Q('q4', ['a', 'b'], 0, ''), E.Q('q5', ['a', 'b'], 0, '')],
  };
  const played = (l, plan) => Array.from(E.loopSteps(l, plan), (s) => `${s.guess ? 'guess ' : s.last ? 'last ' : ''}${s._k}`);
  it('with no plan, steps are played as they are written', () => {
    assert.deepEqual(played(lesson, undefined), ['x-0:0', 'x-0:1', 'x-0:2', 'x-0:3', 'x-0:4', 'x-0:5']);
  });
  it('with a plan: a guess, each card with its question, the questions left, the opening question', () => {
    assert.deepEqual(played(lesson, { open: 3, after: { 1: [5] } }), ['guess x-0:3', 'x-0:0', 'x-0:1', 'x-0:5', 'x-0:4', 'last x-0:3']);
  });
  it('a step that already has a key keeps it', () => {
    const l = { id: 'review-0', steps: [{ ...E.Q('q', ['a', 'b'], 0, ''), _k: 'tax-1:4' }] };
    assert.deepEqual(played(l, undefined), ['tax-1:4']);
  });

  const html = fs.readFileSync(path.resolve(import.meta.dirname, '..', '..', 'src', 'index.html'), 'utf8');
  const files = [...html.matchAll(/src="js\/(content\/[^"]+)"/g)].map((m) => m[1]);
  const { ALL, LOOP } = loadApp(files, ['ALL', 'LOOP']);
  const written = loadApp(files.filter((f) => f !== 'content/loop.js'), ['ALL']).ALL;
  it('covers the whole payslip topic and nothing else', () => {
    assert.deepEqual(Object.keys(LOOP), Array.from(ALL.filter((l) => l.topic === 'payslip'), (l) => l.id));
  });
  it('new questions come after the steps already written, so the keys of saved mistakes still fit', () => {
    ALL.forEach((l, i) => {
      const before = JSON.stringify(written[i].steps);
      assert.equal(JSON.stringify(l.steps.slice(0, written[i].steps.length)), before, l.id);
      if (!LOOP[l.id]) assert.equal(l.steps.length, written[i].steps.length, l.id);
    });
  });
  for (const id of Object.keys(LOOP)) {
    const l = ALL.find((x) => x.id === id),
      p = LOOP[id],
      steps = Array.from(E.loopSteps(l, p));
    it(`${id}: opens and ends with the same question, and every question is graded once`, () => {
      assert.ok(steps[0].guess && steps.at(-1).last);
      assert.equal(steps[0]._k, steps.at(-1)._k);
      const graded = steps.filter((s) => s.t === 'q' && !s.guess).map((s) => s._k);
      const all = Array.from(l.steps).flatMap((s, i) => (s.t === 'q' ? [`${id}:${i}`] : []));
      assert.deepEqual(graded.toSorted(), all.toSorted());
    });
    it(`${id}: no two cards in a row, except the card that answers the opening question`, () => {
      const pairs = steps.filter((s, i) => s.t === 'c' && steps[i + 1].t === 'c');
      assert.ok(pairs.length <= 1, pairs.map((s) => s.h).join(' | '));
    });
    it(`${id}: questions come after cards only, and the "let's check" card is not shown`, () => {
      for (const [card, qs] of Object.entries(p.after)) {
        assert.equal(l.steps[card].t, 'c');
        for (const q of qs) assert.equal(l.steps[q].t, 'q');
      }
      assert.ok(!steps.some((s) => s.tag === 'תרגול'));
    });
  }
});
