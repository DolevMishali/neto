// Unit tests for the guided refund tracker rules (src/js/lib/rguide.js).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const { rgYear, rgPlan, RG_STATUS } = loadApp(['lib/rguide.js'], ['rgYear', 'rgPlan', 'RG_STATUS']);
const keys = (p) => [...p.docs.map((d) => d.k)];

describe('rgYear', () => {
  it('fills defaults for a missing or broken year', () => {
    for (const raw of [undefined, null, 'x', [], { e: 7, s: -1, r: 'degree', g: [] }]) {
      const y = rgYear(raw);
      assert.equal(y.e, null);
      assert.equal(y.s, 0);
      assert.deepEqual([...y.r], []);
      assert.equal(y.c, false);
      assert.equal(y.f, false);
    }
  });
  it('drops unknown reasons', () => {
    assert.deepEqual([...rgYear({ r: ['degree', 'lottery'] }).r], ['degree']);
  });
  it('has four statuses', () => {
    assert.equal(RG_STATUS.length, 4);
  });
});

describe('rgPlan', () => {
  it('always asks for the 106 and bank details', () => {
    assert.deepEqual(keys(rgPlan({ e: 1 })), ['106', 'bank']);
  });
  it('adds a document per ticked reason, in a fixed order', () => {
    assert.deepEqual(keys(rgPlan({ e: 1, r: ['pension', 'degree', 'kids'] })), ['106', 'degree', 'pension', 'bank']);
  });
  it('no work that year: no documents, and no 106 reminder', () => {
    const p = rgPlan({ e: 0, r: ['degree'] });
    assert.equal(p.noWork, true);
    assert.deepEqual(keys(p), []);
    assert.equal(p.need106, false);
  });
  it('two employers without coordination: debt warning; with coordination: none', () => {
    assert.equal(rgPlan({ e: 2 }).debt, true);
    assert.equal(rgPlan({ e: 3 }).debt, true);
    assert.equal(rgPlan({ e: 2, c: true }).debt, false);
    assert.equal(rgPlan({ e: 1 }).debt, false);
  });
  it('asks for the 106 only once employers are known and it is not ticked', () => {
    assert.equal(rgPlan({}).need106, false);
    assert.equal(rgPlan({ e: 1 }).need106, true);
    assert.equal(rgPlan({ e: 1, f: true }).need106, false);
  });
  it('counts collected documents among those still needed', () => {
    const p = rgPlan({ e: 1, g: { 106: 1, degree: 1 } });
    assert.equal(p.got, 1); // the degree document is not needed without the reason
  });
});
