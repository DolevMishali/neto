// Unit tests for the age that grows with time (ageRoll in src/js/lib/age-profiles.js).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const A = loadApp(['lib/age-profiles.js'], ['ageRoll']);
// a plain object of this realm, so deepEqual compares values only
const ageRoll = (...a) => ({ ...A.ageRoll(...a) });

describe('age grows with time', () => {
  it('stays the same until a full year has passed', () => {
    assert.deepEqual(ageRoll(17, '2026-12-21', '2026-12-21'), { age: 17, at: '2026-12-21' });
    assert.deepEqual(ageRoll(17, '2026-12-21', '2027-12-20'), { age: 17, at: '2026-12-21' });
  });
  it('adds the whole years since the age was entered, and moves the day on', () => {
    assert.deepEqual(ageRoll(17, '2026-12-21', '2027-12-21'), { age: 18, at: '2027-12-21' });
    assert.deepEqual(ageRoll(15, '2026-03-01', '2029-06-30'), { age: 18, at: '2029-03-01' });
  });
  it('an age saved before the day was kept counts as entered today', () => {
    assert.deepEqual(ageRoll(30, undefined, '2026-12-21'), { age: 30, at: '2026-12-21' });
  });
  it('no age: nothing changes', () => {
    assert.deepEqual(ageRoll(0, undefined, '2026-12-21'), { age: 0, at: undefined });
  });
  it('never goes above 110', () => {
    assert.equal(ageRoll(109, '2020-01-01', '2026-12-21').age, 110);
  });
});
