// The temporary tax exemption for olim (Tax Authority circular 7/2026) is not for every new immigrant.
// Window end: 10.2.2027 on the Tax Authority's service page (updated 22.10.2026); the circular still says 31.12.2026.
// The app never asks for an arrival date or a residence status, so it must not decide who is entitled:
// these tests check what the lesson says, in all five languages. All the cases here are invented.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { loadApp } from './load.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const content = [...read('src/index.html').matchAll(/<script src="js\/(content\/[^"]+)"/g)].map((m) => m[1]);
// the raw lessons (before the placeholders are filled), as the dictionaries know them
const { TOPICS, RATES } = loadApp([...content, 'lib/rates.js'], ['TOPICS', 'RATES'], { S: {} });
const { fillRates } = loadApp(
  [...content, 'lib/rates.js', 'lib/calc.js', 'lib/dates.js', 'ui/format.js', 'lib/rate-examples.js', 'lib/rate-fill.js'],
  ['fillRates'],
  { S: {}, LANG: 'he' },
);
const DICTS = Object.fromEntries(
  Object.entries({ en: 'dict', ar: 'ar', ru: 'ru', am: 'am' }).map(([l, f]) => [l, JSON.parse(read(`i18n/${f}.json`))]),
);
const LANGS = ['he', ...Object.keys(DICTS)];
const tr = (lang, he) => {
  const s = lang === 'he' ? he : DICTS[lang][he];
  assert.ok(s, `${lang}: not translated: ${he}`);
  return s;
};

const steps = TOPICS.olim.lessons.find((l) => l.name === 'עולים ומס הכנסה').steps;
const CARD = steps.find((s) => s.b?.includes('{{R:olimExemptCap}}'));
const [RULE, UNSURE, CAP] = CARD.b.match(/<p>.*?<\/p>/g);
const part = (lang, i) => tr(lang, CARD.b).match(/<p>.*?<\/p>/g)[i];

const DATE = /(?<![\d.])(\d{1,2})\.(\d{1,2})\.(20\d\d)(?!\d)/g;
const days = (s) => [...s.matchAll(DATE)].map(([, d, m, y]) => Date.UTC(y, m - 1, d));
const at = (y, m, d) => Date.UTC(y, m - 1, d);

test('the arrival window on screen puts each boundary date on the right side, in every language', () => {
  const cases = [
    ['the day before the window', at(2025, 11, 4), false],
    ['its first day', at(2025, 11, 5), true],
    ['inside it', at(2026, 7, 1), true],
    ['the original end, before the extension', at(2026, 12, 31), true],
    ['inside the extension', at(2027, 1, 1), true],
    ['its last day', at(2027, 2, 10), true],
    ['the day after it', at(2027, 2, 11), false],
  ];
  const texts = { rule: RULE, 'figure title': RATES.olimExemptCap.t, explanation: steps.find((s) => s.e?.startsWith('הפטור הזמני הוא רק')).e };
  for (const lang of LANGS)
    for (const [where, he] of Object.entries(texts)) {
      const w = days(where === 'rule' ? part(lang, 0) : tr(lang, he));
      assert.equal(w.length, 2, `${lang}, ${where}: a start and an end date`);
      for (const [what, day, inside] of cases) assert.equal(w[0] <= day && day <= w[1], inside, `${lang}, ${where}: ${what}`);
    }
});

test('both eligible groups are named, and it is not offered to every new immigrant', () => {
  const words = {
    he: ['עולים חדשים', 'תושבים חוזרים ותיקים', 'רק למי', 'לא לכל העולים'],
    en: ['new immigrants', 'veteran returning residents', 'only for', 'not for every immigrant'],
    ar: ['كقادمين جدد', 'كمقيمين عائدين قدامى', 'فقط لمن', 'ليس لكل القادمين الجدد'],
    ru: ['новый репатриант', 'ветеран-возвращенец', 'только для тех', 'не для всех репатриантов'],
    am: ['አዲስ ዖሊም', 'የቆዩ ተመላሽ ነዋሪዎች', 'ብቻ ነው', 'ለሁሉም ዖሊም አይደለም'],
  };
  for (const lang of LANGS) {
    const [oleh, returning, only, title] = words[lang];
    for (const w of [oleh, returning, only]) assert.ok(part(lang, 0).includes(w), `${lang}: ${w}`);
    assert.match(part(lang, 0), /(?<!\d)10(?!\d)/, `${lang}: 10 years abroad for a veteran returning resident`);
    assert.ok(tr(lang, CARD.h).includes(title), `${lang}: ${title}`);
  }
});

test('the lesson says on the card itself that it cannot determine entitlement', () => {
  const words = {
    he: ['לא יכול לקבוע', 'מרכז החיים', 'רשות המסים'],
    en: ["can't determine", 'center of life', 'Tax Authority'],
    ar: ['لا يمكن لهذا الدرس أن يحدد', 'مركز الحياة', 'سلطة الضرائب'],
    ru: ['не может определить', 'центр вашей жизни', 'Налоговом управлении'],
    am: ['ሊወስን አይችልም', 'የሕይወት ማዕከ', 'በግብር ባለሥልጣን'],
  };
  assert.ok(UNSURE);
  for (const lang of LANGS) for (const w of words[lang]) assert.ok(part(lang, 1).includes(w), `${lang}: ${w}`);
});

test('the example cases: in the window, after it, certificate without the move, date unknown', () => {
  const [noa, dan, maya, yossi] = CARD.ex.b.match(/<p>.*?<\/p>/g);
  const [from, to] = days(RULE);
  assert.ok(from <= days(noa)[0] && days(noa)[0] <= to);
  assert.match(noa, /בתוך התקופה.*בודקים את שאר התנאים/); // inside the window is not yet "entitled"
  assert.ok(days(dan)[0] > to);
  assert.match(dan, /לא חל/);
  assert.match(maya, /תעודת עולה ב-2026.*מאז 2021.*לא חל/);
  assert.equal(days(yossi).length, 0);
  assert.match(yossi, /אי אפשר לדעת/);
  for (const lang of LANGS) assert.deepEqual(days(tr(lang, CARD.ex.b)), days(CARD.ex.b), lang);
});

test('the questions: arriving after the window is a no, a certificate alone is not enough', () => {
  const late = steps.find((s) => s.q?.includes('1.3.2027'));
  assert.ok(days(late.q)[0] > days(RULE)[1]);
  assert.match(late.o[late.a], /^לא,/);
  assert.equal(late.o.filter((o) => o.startsWith('כן')).length, 2);
  const cert = steps.find((s) => s.q?.startsWith('תעודת עולה מ-2026'));
  assert.equal(cert.o[cert.a], 'לא נכון');
  for (const lang of LANGS) for (const part of [late.q, ...late.o, late.e, cert.q, ...cert.o, cert.e]) tr(lang, part);
  for (const lang of LANGS) assert.deepEqual(days(tr(lang, late.q)), days(late.q), lang);
});

test('2026 stays as it was: same ceiling and year, and the part-year rule is stated', () => {
  assert.equal(RATES.olimExemptCap.v, '600,000');
  assert.equal(RATES.olimExemptCap.eff, '2026');
  assert.ok(CAP);
  for (const lang of LANGS) {
    const text = fillRates(part(lang, 2));
    assert.ok(text.includes('600,000') && text.includes('2026'), `${lang}: ${text}`);
    assert.ok(!/1,000,000|350,000|150,000|2027/.test(text), `${lang}: a later year's ceiling`);
  }
});

test('the 2026 cap follows the period of residence, and the card says what to check', () => {
  // [the cap paragraph, the paragraph on entitlement]
  const words = {
    he: ['באופן יחסי לתקופה שבה היו תושבי ישראל באותה שנה', 'אם עומדים בתנאים ומה צריך להגיש'],
    en: ['proportional to the part of that year in which they were residents', 'whether you meet the conditions and what you need to submit'],
    ar: ['بشكل نسبي حسب الفترة', 'إن كنتم تستوفون الشروط وما الذي يجب تقديمه'],
    ru: ['пропорционально времени', 'соответствуете ли вы условиям и что нужно подать'],
    // still the earlier, shorter wording: the new Amharic sentences wait for a fluent reviewer
    am: ['ተመጣጣኝ', 'በግብር ባለሥልጣን አረጋግጡ'],
  };
  for (const lang of LANGS) {
    assert.ok(part(lang, 2).includes(words[lang][0]), `${lang}: part-year cap`);
    assert.ok(part(lang, 1).includes(words[lang][1]), `${lang}: what to check`);
  }
});

test('the older questions keep their place, so saved review keys still point at them', () => {
  assert.equal(steps[5].q, 'עולה חדש פטור ממס על הכנסה מחו"ל למשך 10 שנים מהעלייה.');
  assert.equal(steps[6].q, 'עולה לא עדכן את המעסיק על נקודות הזיכוי. מה אפשר לעשות?');
  const said = +steps[4].b.match(/\d+/)[0];
  assert.equal(steps.filter((s) => s.t === 'q').length, said);
});
