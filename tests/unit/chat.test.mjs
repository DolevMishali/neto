// The AI chat takes every official figure from RATES: no copy of a figure in its instructions, in any language.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { loadApp } from './load.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const FILES = ['lib/rates.js', 'lib/calc.js', 'lib/dates.js', 'ui/format.js', 'lib/rate-fill.js', 'chat/prompt.js'];
const load = () => loadApp(FILES, ['RATES', 'RATES_V', 'SYS', 'sysNow', 'fillRates'], { ALL: [], S: {} });

const { SYS } = load();
const texts = { he: SYS };
for (const [lang, f] of Object.entries({ en: 'dict', ar: 'ar', ru: 'ru', am: 'am' }))
  texts[lang] = JSON.parse(read(`i18n/${f}.json`))[SYS];

// Numbers that may be written out: the shape of the answer, and rules fixed by law or practice that RATES
// does not hold. A yearly figure never belongs here: put it in RATES and name it in the text as {{R:key}}.
const FIXED = [
  ...['4', '2', '3'], // up to 4 points, or 2-3 sentences
  ...['2.5%', '7.5%', '6'], // study fund: employee, employer, years until it is liquid
  '3', // rental security: months of rent
  ...['12', '18', '90'], // unemployment: months of work out of the last months; days to wait after resigning
  ...['67', '62', '65', '5%', '70'], // retirement ages; allowance deferral bonus per year, up to age
];
const PLACE = /\{\{\w+:\w+\}\}/g;
const numbers = (s) => (s.replace(PLACE, ' ').match(/\d(?:[\d,.]*\d)?%?/g) || []).sort();

for (const [lang, text] of Object.entries(texts)) {
  test(`chat instructions (${lang}): no official figure is written out`, () => {
    assert.ok(text, 'no translation');
    assert.deepEqual(numbers(text), [...FIXED].sort());
  });
  test(`chat instructions (${lang}): the same figures from RATES as in Hebrew, all known`, () => {
    const names = (s) => s.match(PLACE).sort();
    assert.deepEqual(names(text), names(SYS));
    const { RATES, fillRates } = load();
    for (const p of names(text)) {
      assert.ok(RATES[p.slice(4, -2)], `${p} is not in RATES`);
      assert.ok(fillRates(p), `${p} is empty`);
    }
    assert.doesNotMatch(fillRates(text), /\{\{|\}\}|undefined|NaN/);
  });
}

test('every figure in the chat follows a change in RATES', () => {
  const app = load();
  for (const p of new Set(SYS.match(PLACE))) {
    const [, kind, key] = p.match(/(\w+):(\w+)/);
    const r = app.RATES[key],
      field = kind === 'E' ? 'eff' : 'v',
      old = r[field],
      before = app.sysNow();
    r[field] = Array.isArray(old) ? [0.11, 0.12, 0.13] : typeof old === 'number' ? 98765 : '98765';
    assert.notEqual(app.sysNow(), before, `${p} does not reach the chat`);
    r[field] = old;
  }
});

test('the chat gets the figures as the app shows them, and the date they are right for', () => {
  const { sysNow, RATES_V, fillRates } = load();
  assert.ok(sysNow().includes(`(שנה-חודש-יום). הנתונים הרשמיים למעלה נכונים ל-${RATES_V} (שנה-חודש)`));
  assert.equal(fillRates('{{M:studySalaryCap}}'), '15,712'); // 188,544 a year / 12
  assert.equal(fillRates('{{R:minWageHour}} {{E:minWageHour}}'), '35.40 מ-1.4.2026');
});

test('no number in the other texts of the chat', () => {
  const code = read('src/js/chat/chat.js') + read('src/js/chat/prompt.js').replace(/const SYS = `[^`]*`/, '');
  const literals = code.replace(/\$\{[^{}]*\}/g, ' ').match(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g);
  const texts = literals.map((l) => l.replace(/<[^>]*>/g, ' ')).filter((l) => /[א-ת]/.test(l));
  assert.ok(texts.length > 10, 'found no texts');
  const bad = texts.filter((l) => /\d/.test(l));
  assert.deepEqual(bad, []);
});
