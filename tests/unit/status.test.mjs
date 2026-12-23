// Unit tests for the statuses offered at each age (STATUS_AGE in src/js/lib/personalize.js).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const S = {};
const P = loadApp(['lib/personalize.js'], ['STATUS', 'STATUS_AGE', 'stFits', 'stList'], { S });
const at = (age) => P.STATUS.map((x) => x[0]).filter((k) => P.stFits(k, age));

describe('status by age', () => {
  it('offers what suits the age', () => {
    assert.deepEqual([...at(12)], ['pupil']);
    assert.deepEqual([...at(15)], ['emp', 'pupil']);
    assert.deepEqual([...at(17)], ['emp', 'student', 'pupil']);
    assert.deepEqual([...at(19)], ['emp', 'self', 'student', 'pupil']);
    assert.deepEqual([...at(30)], ['emp', 'self', 'student']);
    assert.deepEqual([...at(45)], ['emp', 'self', 'student', 'retired']); // early retirement
    assert.deepEqual([...at(80)], ['emp', 'self', 'student', 'retired']);
  });
  it('offers everything when no age was given', () => {
    assert.equal(at(0).length, P.STATUS.length);
    assert.equal(at(NaN).length, P.STATUS.length);
  });
  it('every status has ages', () => {
    for (const x of P.STATUS) assert.ok(P.STATUS_AGE[x[0]], x[0]);
  });
  it('a saved status that does not fit the age is not used, and stays saved', () => {
    S.status = ['retired', 'pupil'];
    S.age = 12;
    assert.deepEqual([...P.stList()], ['pupil']);
    S.age = 45;
    assert.deepEqual([...P.stList()], ['retired']);
    assert.deepEqual(S.status, ['retired', 'pupil']);
    S.status = 'retired'; // the form older versions saved
    S.age = 0;
    assert.deepEqual([...P.stList()], ['retired']);
  });
});
