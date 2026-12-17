// Unit tests for the payslip X-ray (src/js/lib/slip-lines.js): matching printed line labels to
// the dictionary, reading numbers and splitting pdf.js text lines, on the real lesson content.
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
const A = loadApp(
  [
    'content/helpers.js',
    'content/categories.js',
    ...topics,
    'content/order.js',
    'lib/find.js',
    'lib/slip-lines.js',
  ],
  [
    'ALL',
    'fold',
    'SLIP_KINDS',
    'SLIP_LINES',
    'slipLineFind',
    'slipNum',
    'slipSegments',
    'slipXray',
    'slipLineSearch',
    'slipBackwards',
    'slipRev',
  ],
);
const id = (label) => (A.slipLineFind(label) || {}).id || null;

describe('dictionary', () => {
  it('every entry is complete, with a known kind and an existing lesson', () => {
    const kinds = new Set(A.SLIP_KINDS.map(([k]) => k));
    const lessons = new Set(A.ALL.map((l) => l.id));
    const ids = new Set();
    for (const e of A.SLIP_LINES) {
      assert.ok(e.id && !ids.has(e.id), `duplicate or empty id ${e.id}`);
      ids.add(e.id);
      assert.ok(kinds.has(e.k), `${e.id} kind ${e.k}`);
      assert.ok(typeof e.re.test === 'function' && e.name && e.what, e.id);
      if (e.lesson) assert.ok(lessons.has(e.lesson), `${e.id} lesson ${e.lesson}`);
    }
  });
  it('matches common printed labels to the right line', () => {
    const cases = {
      'מס הכנסה': 'tax',
      'ביטוח לאומי': 'bl',
      'מס בריאות': 'health',
      'פנסיה עובד': 'penW',
      'תגמולי מעסיק': 'penE',
      'תגמולים עובד': 'penW',
      'קרן השתלמות עובד': 'hishW',
      'השתלמות מעסיק': 'hishE',
      פיצויים: 'sev',
      'ברוטו למס': 'gbase',
      'שכר מבוטח': 'gbase',
      'סה"כ ברוטו': 'gross',
      'סה"כ תשלומים': 'gross',
      'סה"כ ניכויים': 'dedT',
      'נטו לתשלום': 'net',
      'שכר יסוד': 'base',
      'שעות נוספות 125%': 'ot',
      'גלובלי שעות נוספות': 'gotime',
      נסיעות: 'travel',
      'דמי הבראה': 'havraa',
      'דמי מחלה': 'sick',
      'יתרת חופשה': 'bal',
      'שווי רכב': 'car',
      'נקודות זיכוי': 'points',
      'תיאום מס': 'coord',
      'ימי עבודה': 'days',
      'ערך שעה': 'rate',
      מקדמה: 'adv',
      'החזר מס': 'taxR',
      'תגמול מילואים': 'army',
    };
    for (const [label, want] of Object.entries(cases)) assert.equal(id(label), want, label);
  });
  it('reads a label that came out backwards', () => {
    assert.equal(id(A.slipRev('דמי הבראה')), 'havraa');
    assert.equal(A.slipBackwards(A.slipRev('סך הכל תשלומים')), true);
    assert.equal(A.slipBackwards('סך הכל תשלומים'), false);
  });
  it('knows nothing about text with no Hebrew', () => {
    assert.equal(A.slipLineFind('1,234.00'), null);
    assert.equal(A.slipLineFind(''), null);
  });
});

describe('numbers and lines', () => {
  it('reads printed numbers', () => {
    assert.equal(A.slipNum('9,000.00'), 9000);
    assert.equal(A.slipNum('-50'), -50);
    assert.equal(A.slipNum('50-'), -50);
    assert.equal(A.slipNum('12'), 12);
    assert.equal(A.slipNum('abc'), null);
    assert.equal(A.slipNum(','), null);
  });
  it('splits a two-column line and takes the last number as the amount', () => {
    const segs = A.slipSegments([
      { x: 500, s: 'שכר יסוד' },
      { x: 400, s: '160' },
      { x: 350, s: '9,000.00' },
      { x: 300, s: 'מס הכנסה' },
      { x: 200, s: '450.00' },
    ]);
    assert.equal(segs.length, 2);
    assert.equal(segs[0].e.id, 'base');
    assert.equal(segs[0].amount, 9000);
    assert.deepEqual([...segs[0].nums], [160, 9000]);
    assert.equal(segs[1].e.id, 'tax');
    assert.equal(segs[1].amount, 450);
  });
  it('keeps unknown lines only when their number looks like money', () => {
    const rows = A.slipXray([
      [
        { x: 500, s: 'מספר עובד' },
        { x: 300, s: '12345' },
      ],
      [
        { x: 500, s: 'תוספת כוננות מיוחדת' },
        { x: 300, s: '300.00' },
      ],
      [
        { x: 500, s: 'משהו לא מוכר' },
        { x: 300, s: '1,200.00' },
      ],
      [
        { x: 500, s: 'נטו לתשלום' },
        { x: 300, s: '7000' },
      ],
    ]);
    assert.deepEqual(
      rows.map((r) => (r.e ? r.e.id : r.label)),
      ['shift', 'משהו לא מוכר', 'net'],
    );
  });
});

describe('search', () => {
  it('finds by printed label or by words', () => {
    assert.equal(A.slipLineSearch('הבראה', A.fold)[0].id, 'havraa');
    assert.equal(A.slipLineSearch('שווי רכב', A.fold)[0].id, 'car');
    assert.equal(A.slipLineSearch('תגמולי מעסיק', A.fold)[0].id, 'penE');
    assert.deepEqual([...A.slipLineSearch('', A.fold)], []);
    assert.ok(A.slipLineSearch('נ', A.fold).length <= 8);
  });
});
