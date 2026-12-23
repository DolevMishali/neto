// Unit tests for the end-of-unit tests (src/js/lib/exam.js): size, question choice, score and record.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const E = loadApp(
  ['content/helpers.js', 'lib/steps.js', 'lib/exam.js'],
  ['EXAM_PASS', 'examSize', 'examPool', 'examPick', 'examScore', 'examRecord', 'T', 'isTF'],
);
const plain = (x) => JSON.parse(JSON.stringify(x));
// lessons with n questions each (and a card first)
const lessons = (k, n) =>
  Array.from({ length: k }, (_, i) => ({
    id: 't-' + i,
    steps: [
      { t: 'c', h: 'card' },
      ...Array.from({ length: n }, (_, j) => ({ t: 'q', q: `q${i}.${j}`, o: ['a', 'b'], a: 0 })),
    ],
  }));
// a seeded random, so a test that depends on the shuffle is repeatable
const seeded = (s) => () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;

describe('exam size', () => {
  it('is half the questions, between 5 and 10', () => {
    assert.equal(E.examSize(8), 5);
    assert.equal(E.examSize(13), 6);
    assert.equal(E.examSize(17), 8);
    assert.equal(E.examSize(20), 10);
    assert.equal(E.examSize(45), 10);
  });
  it('takes every question when there are fewer than 5', () => {
    assert.equal(E.examSize(4), 4);
    assert.equal(E.examSize(0), 0);
  });
  it('passes at 70%', () => assert.equal(E.EXAM_PASS, 70));
});

describe('exam questions', () => {
  const pool = E.examPool(lessons(3, 4));
  it('takes only questions, keyed by lesson and step', () => {
    assert.equal(pool.length, 12);
    assert.equal(pool[0]._k, 't-0:1');
    assert.equal(pool[0]._lid, 't-0');
    assert.equal(pool[11]._k, 't-2:4');
  });
  it('picks n different questions', () => {
    const qs = E.examPick(pool, [], 6, seeded(1));
    assert.equal(qs.length, 6);
    assert.equal(new Set(qs.map((s) => s._k)).size, 6);
  });
  it('asks other questions on a retake when there are enough', () => {
    const a = E.examPick(pool, [], 6, seeded(2)),
      b = E.examPick(
        pool,
        a.map((s) => s._k),
        6,
        seeded(3),
      );
    assert.equal(b.filter((s) => a.some((x) => x._k === s._k)).length, 0);
  });
  it('fills up with old questions when there are not enough new ones', () => {
    const a = E.examPick(pool, [], 8, seeded(4)),
      b = E.examPick(
        pool,
        a.map((s) => s._k),
        8,
        seeded(5),
      );
    assert.equal(b.length, 8);
    // the 4 questions not asked before all come first
    const fresh = pool.filter((s) => !a.some((x) => x._k === s._k)).map((s) => s._k);
    assert.deepEqual(new Set(b.slice(0, 4).map((s) => s._k)), new Set(fresh));
  });
  it('keeps true and false within one of each other when the pool has other questions', () => {
    // 9 false and 2 true statements and 12 choice questions, as in a real class unit
    const steps = [
      ...Array.from({ length: 9 }, (_, i) => E.T('f' + i, 0)),
      ...Array.from({ length: 2 }, (_, i) => E.T('t' + i, 1)),
      ...Array.from({ length: 12 }, (_, i) => ({ t: 'q', q: 'c' + i, o: ['a', 'b', 'c'], a: 0 })),
    ];
    const p = E.examPool([{ id: 'u', steps }]);
    for (let i = 1; i <= 50; i++) {
      const tf = E.examPick(p, [], 10, seeded(i)).filter((s) => E.isTF(s)),
        yes = tf.filter((s) => s.a === 0).length;
      assert.ok(Math.abs(tf.length - 2 * yes) <= 1, `seed ${i}: ${yes} true of ${tf.length}`);
    }
  });
  it('still fills the test when only true/false questions are left', () => {
    const p = E.examPool([{ id: 'u', steps: Array.from({ length: 6 }, (_, i) => E.T('f' + i, 0)) }]);
    assert.equal(E.examPick(p, [], 5, seeded(1)).length, 5);
  });
  it('does not change the pool', () => {
    const keys = pool.map((s) => s._k).join();
    E.examPick(pool, [], 5, seeded(6));
    assert.equal(pool.map((s) => s._k).join(), keys);
  });
});

describe('exam score', () => {
  const qs = E.examPool(lessons(2, 5)).slice(0, 10);
  it('counts first answers and finds the weak lessons', () => {
    const r = E.examScore(qs, new Set(['q1.0', 'q1.3', 'q1.4']));
    assert.deepEqual(plain(r), { ok: 7, n: 10, score: 70, pass: true, weak: ['t-1'] });
  });
  it('fails below 70%', () => {
    const r = E.examScore(qs, new Set(['q0.0', 'q1.0', 'q1.1', 'q1.2']));
    assert.equal(r.score, 60);
    assert.equal(r.pass, false);
    assert.deepEqual(plain(r.weak), ['t-0', 't-1']);
  });
  it('scores an empty test as 0', () => assert.equal(E.examScore([], new Set()).score, 0));
});

describe('exam record', () => {
  const qs = E.examPool(lessons(1, 6)).slice(0, 5);
  it('keeps the best score and counts tries', () => {
    let t = E.examRecord(null, qs, { score: 80, weak: [], pass: true }, '2026-12-16');
    t = E.examRecord(t, qs, { score: 40, weak: ['t-0'], pass: false }, '2026-12-17');
    assert.deepEqual(plain(t), {
      best: 80,
      last: 40,
      tries: 2,
      prev: qs.map((s) => s._k),
      weak: ['t-0'],
      pass: '2026-12-16',
    });
  });
  it('records the day it was first passed', () => {
    let t = E.examRecord(null, qs, { score: 50, weak: ['t-0'], pass: false }, '2026-12-16');
    assert.equal(t.pass, null);
    t = E.examRecord(t, qs, { score: 90, weak: [], pass: true }, '2026-12-18');
    assert.equal(t.pass, '2026-12-18');
  });
  it('has no pass field without a date (class mode)', () => {
    const t = E.examRecord(undefined, qs, { score: 90, weak: [] });
    assert.equal('pass' in t, false);
    assert.equal(t.tries, 1);
  });
});
