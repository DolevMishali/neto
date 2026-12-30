// Unit tests for the stored state (src/js/lib/store.js): what is loaded or restored is checked, not trusted.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';
import { GOOD } from '../fixtures/state.mjs';

const XSS = '<img src=x onerror=alert(1)>';
const plain = (x) => JSON.parse(JSON.stringify(x));

// the store with a given stored text; returns the state after loading, sanitize(), and the storage itself
function open(raw) {
  const mem = new Map(raw == null ? [] : [['shekel-v1', raw]]);
  const localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const noop = () => {};
  const app = loadApp(['lib/store.js'], ['S', 'sanitize'], {
    localStorage,
    window: { name: '' },
    document: { addEventListener: noop },
    addEventListener: noop,
    setTimeout,
    clearTimeout,
  });
  return { ...app, mem };
}
const { sanitize } = open(null);
const clean = (v) => plain(sanitize(v));

// a full state as the app writes it: nothing in it may be changed
describe('stored state', () => {
  it('keeps everything the app writes, unchanged', () => {
    const r = clean(GOOD);
    assert.deepEqual(r.bad, []);
    assert.deepEqual(r.out, GOOD);
  });
  it('keeps the old forms and keys it does not know', () => {
    const r = clean({ status: 'emp', someday: { a: 1 }, v: 1 });
    assert.deepEqual(r, { out: { status: 'emp', someday: { a: 1 }, v: 2 }, bad: [] });
  });
  it('lets no markup through where a number, a code or a date is expected', () => {
    const r = clean({
      age: XSS,
      ageAt: XSS,
      xp: XSS,
      streak: [XSS],
      theme: XSS,
      lang: XSS,
      done: { 'tax-0': XSS, 'tax-1': 50 },
      ut: { tax: { best: XSS, tries: 1 } },
      cls: {
        st: { ...GOOD.cls.st, done: { a: XSS }, tests: { money: { best: XSS } } },
        tc: {
          t: [
            { ...GOOD.cls.tc.teacher[0], code: XSS },
            { ...GOOD.cls.tc.teacher[0], res: { a: { money: { done: XSS, score: XSS } } } },
          ],
        },
      },
    });
    assert.ok(!JSON.stringify(r.out).includes('<img'), JSON.stringify(r.out));
    assert.equal(r.out.done['tax-1'], 50);
    assert.equal(r.out.cls.tc.t.length, 1);
    assert.deepEqual(r.out.cls.tc.t[0].res, { a: { money: { done: 0, score: null } } });
  });
  it('drops a student record without a class code', () => {
    const r = clean({ cls: { mode: 'class', role: 'student', st: { nick: 'a' } } });
    assert.deepEqual(r.out.cls, { mode: 'class', role: 'student' });
  });
  it('completes a budget with missing parts', () => {
    assert.deepEqual(clean({ bud: {} }), { out: { bud: { inc: '', v: {} }, v: 2 }, bad: ['bud'] });
  });
  it('loads a damaged state, and keeps the original aside', () => {
    const raw = JSON.stringify({ ...GOOD, age: XSS });
    const { S, mem } = open(raw);
    assert.equal(S.age, undefined);
    assert.equal(S.xp, 45);
    assert.equal(mem.get('shekel-v1-bad'), raw);
  });
  it('starts fresh from text that is not a state, and keeps it aside', () => {
    for (const raw of ['{oops', '[1]', '"x"']) {
      const { S, mem } = open(raw);
      assert.equal(S.xp, 0);
      assert.equal(mem.get('shekel-v1-bad'), raw);
    }
  });
});
