// Unit tests for "my money on the table" (src/js/lib/money.js): which checks each profile gets.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const { MQ, MONEY_RULES, moneyOpps } = loadApp(
  ['content/helpers.js', 'lib/rates.js', 'lib/calc.js', 'lib/money.js'],
  ['MQ', 'MONEY_RULES', 'moneyOpps'],
);
const DEC = new Date(2026, 11, 13),
  MAR = new Date(2027, 2, 1);
const ids = (answers, now = MAR) => [...moneyOpps(answers, now).map((o) => o.id)];

describe('moneyOpps', () => {
  it('no answers: nothing to check', () => {
    assert.deepEqual(ids([]), []);
  });
  it('discharged soldier with a degree: refund, credit points, release grant', () => {
    assert.deepEqual(ids(['army', 'degree']), ['refund', 'credit', 'army']);
  });
  it('parent: credit points, refund and the child savings plan', () => {
    const got = ids(['kids']);
    assert.ok(
      ['refund', 'credit', 'kidsave'].every((x) => got.includes(x)),
      got.join(),
    );
    assert.equal(got.length, 3);
  });
  it('two jobs: refund and tax coordination', () => {
    assert.deepEqual(ids(['twojobs']), ['refund', 'coord']);
  });
  it('laid off: refund and unemployment benefit', () => {
    assert.deepEqual(ids(['jobless']), ['refund', 'unemp']);
  });
  it('low pay alone: the work grant only', () => {
    assert.deepEqual(ids(['lowpay']), ['grant']);
  });
  it('old funds alone: the funds check only', () => {
    assert.deepEqual(ids(['oldfunds']), ['funds']);
  });
  it('more matching answers rank higher, then rule order', () => {
    assert.deepEqual(ids(['jobless', 'twojobs', 'oldfunds']), ['refund', 'coord', 'unemp', 'funds']);
  });
  it('in the last two months of the year the refund comes first, with its deadline', () => {
    const o = moneyOpps(['degree', 'army', 'kids', 'reserve'], DEC);
    assert.equal(o[0].id, 'refund');
    assert.equal(o[0].soon, true);
    assert.equal(o[0].oldest, 2020);
    assert.equal(o[0].lastDay, '31.12.2026');
  });
  it('unknown answers are ignored', () => {
    assert.deepEqual(ids(['nope']), []);
  });
});

describe('MONEY_RULES content', () => {
  const qids = new Set(MQ.map((q) => q[0]));
  it('every rule is reachable from a question and links to a source', () => {
    for (const r of MONEY_RULES) {
      assert.ok(r.when.length && r.when.every((q) => qids.has(q)), r.id);
      assert.ok(r.kz && r.how.length, r.id);
    }
  });
  it('carries no amounts: no shekel figures in any text', () => {
    const text = JSON.stringify([MQ, MONEY_RULES]);
    assert.equal(/\d[\d,.]*\s*₪|₪\s*\d/.test(text), false);
  });
});
