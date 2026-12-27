// Every official figure that changes with time is written once, in src/js/lib/rates.js. Lessons, questions and tools
// name it ({{R:key}} and the other placeholders of lib/rate-fill.js), so one update reaches every place and language.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { loadApp } from './load.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const scripts = [...read('src/index.html').matchAll(/<script src="js\/([^"]+)"/g)].map((m) => m[1]);
const LIB = ['lib/rates.js', 'lib/calc.js', 'lib/dates.js', 'ui/format.js', 'lib/rate-examples.js', 'lib/rate-fill.js'];
const FILES = [...scripts.filter((f) => f.startsWith('content/')), ...LIB];
const NAMES = ['RATES', 'RATES_V', 'RATE_EX', 'ALL', 'TOPICS', 'fillRates', 'rateNum', 'rateNums'];
const load = () => loadApp(FILES, NAMES, { S: {}, LANG: 'he' });
const APP = load();
const { RATES, RATES_V, RATE_EX, ALL, TOPICS, fillRates, rateNum, rateNums } = APP;

const PLACE = /\{\{\w+(?::\w+)?\}\}/g;
const num = (s) => parseFloat(s.replace(/,/g, ''));

/* ---------- 1. no typed official figure in the app's code ---------- */
// Source text without comments, ${code}, placeholders and HTML tags; line numbers are kept.
const blank = (m) => m.replace(/[^\n]/g, ' ');
const uncomment = (code) =>
  code
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/([;,{}()\]'`]) +\/\/ .*$/gm, '$1');
function plain(code) {
  let s = uncomment(code);
  for (let p; p !== s; ) [p, s] = [s, s.replace(/\$\{[^{}]*\}/g, blank)];
  return s.replace(PLACE, ' ').replace(/<\/?[a-zA-Z][^<>]*>/g, blank);
}
// A value that is recognizable on its own: 242, 22.60, 1,978,745, 3.25%. Round ones (50%, 20,000) are not: see CONTEXT.
function telling(text) {
  const n = num(text);
  return text.endsWith('%') ? !Number.isInteger(n * 2) || (n > 10 && !Number.isInteger(n)) : (n >= 100 && n % 50 !== 0) || (n > 10 && !Number.isInteger(n));
}
const norm = (text) => num(text) + (text.endsWith('%') ? '%' : '');
const OFFICIAL = new Map();
for (const [name, result] of Object.entries(RATE_EX)) {
  // only results that can't be mistaken for an invented amount: 1,516 or 306.36, not 240
  const text = result();
  if (telling(text) && (num(text) > 1000 || /\.\d/.test(text))) OFFICIAL.set(norm(text), 'example ' + name);
}
for (const [key, { v }] of Object.entries(RATES)) {
  const texts = typeof v === 'string' ? v.match(/\d[\d,]*(?:\.\d+)?%?/g) || [] : [v].flat(3).filter(Number.isFinite).map(String);
  for (const t of texts.filter(telling)) {
    OFFICIAL.set(norm(t), key);
    if (t.endsWith('%')) OFFICIAL.set(String(+(num(t) / 100).toFixed(6)), key); // 18.5% written as 0.185 in a formula
  }
}
// Invented amounts that happen to equal an official figure: file, number, a few words around it.
const COINCIDENCE = [
  ['tools/retirement.js', '3.5%', 'ממוצעת, 3.5%'], // assumed return
  ['content/topics/save-more.js', '0.35%', 'דמי ניהול של 0.35% הם 175'],
  ['content/topics/save.js', '165', 'ואחרי העלויות 165'],
  ['content/topics/work-pay.js', '242', '22 ימי עבודה, הלוך וחזור ב-11'], // 22 days × 11
];
// Round figures, by the words that make them the official one. Write the placeholder instead.
const CONTEXT = [
  [/18% מע"מ|מע"מ[^.]{0,25}\b18%/, 'vatRate'],
  [/25%[^.]{0,20}(?:מס על הרווח|על הרווח|מהרווח|רווחי הון)|(?:מס רווחי? הון|מס על רווחים)[^.\d]{0,25}25%/, 'capitalGainsTax'],
  [/(?:75|70|50)%[^.]{0,20}(?:מימון|משווי הדירה|ממחיר הדירה)|(?:מימון|לממן|משכנתא)[^.\d]{0,30}(?:75|70)%/, 'ltv'],
  [/(?:החזר|מההכנסה הפנויה)[^.\d]{0,30}50%|50% מההכנסה הפנויה/, 'ptiMax'],
  [/47%/, 'taxNoCoordRate'],
  [/תרומ[^.\d]{0,40}35%|35%[^.]{0,25}תרומ/, 'donationCreditRate'],
  [/מס רכישה[^.\d]{0,30}8%|8% מס רכישה/, 'purchTaxAddLow'],
  [/(?:דמי ניהול|מהפקדה)[^.\d]{0,30}עד 6%/, 'feeCapPensionDep'],
  [/(?:משכנתא|לפרוס)[^.\d]{0,30}עד 30 שנ/, 'mortMaxYears'],
  [/(?:הפקיד|הפריש|מעביד|מעסיק|עובד)[^.\d]{0,20}(?:6\.5|18\.5)%/, 'pensionEmployerSave'],
  [/נכו(?:ן|נים) ל(?:שנת 20|ינואר|פברואר|מרץ|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)/, 'V (the date of the data)'],
];
// This year (or a later one) in a text: the text goes out of date. Write {{A:key}}, {{E:key}}, {{V}}, {{VY}} or {{Y:n}}.
const YEAR = /(?<!\d|\/)20(?:2[6-9]|3\d)(?!\d)/;
const YEARS_KEPT = [
  ['lesson/slip-doc.js', 'תלוש שכר · נובמבר 2026'], // the sample payslip
  ['pages/settings.js', 'ההצהרה עודכנה'], // when the page itself was written
  ['pages/settings.js', 'עודכן בדצמבר 2026'],
  ['tools/refund.js', 'בשנת המס 2026'], // a rule about reserve service in 2025
  // names of the sources a lesson cites
  ['content/topics/home-more.js', 'מועצת מקרקעי ישראל, 24.5.2026'],
  ['content/topics/home.js', 'מועדי מכירת הדירה הקודמת (רשות המסים, 2026)'],
  // rules that name their own year, and stories with dates
  ['content/topics/home-more.js', 'התנאי המרכזי: להיות'],
  ['content/topics/rights-more.js', 'עולים פטורים ממס על'],
  ['content/topics/rights-more.js', 'יש פטור זמני ממס על'], // the olim temporary order: its years and arrival window
  ['content/topics/rights-more.js', 'הפכה לתושבת ישראל'],
  ['content/topics/rights-more.js', 'הפטור הזמני הוא רק למי'],
  ['content/topics/rights-more.js', 'תעודת עולה מ-2026'],
  ['content/topics/work-changes.js', 'עבדתם ב-2025 בשתי עבודות'],
  ['content/topics/work-changes.js', 'במהלך 2025'],
  ['content/topics/work-pay.js', 'השתחרר בפברואר 2025'],
  ['content/topics/work-pay.js', 'סיימתם תואר של 3 שנים ביולי 2025'],
  ['content/topics/work-pay.js', '2021 + 6 = 2027'],
  ['content/topics/work-pay.js', 'ההפקדה הראשונה הייתה במרץ 2021'],
];
const NOT_CURRENT = ['content/reels.js']; // describes videos that were already recorded

function typed(file, code) {
  const out = [];
  plain(code)
    .split('\n')
    .forEach((line, i) => {
      const at = `${file}:${i + 1}`;
      for (const m of line.matchAll(/(?<![\d.,\w-]|-\d)\d[\d,]*(?:\.\d+)?%?/g)) {
        const key = OFFICIAL.get(norm(m[0]));
        if (!key) continue;
        const near = line.slice(Math.max(0, m.index - 60), m.index + 60);
        if (!COINCIDENCE.some(([f, n, words]) => f === file && n === m[0] && line.includes(words)))
          out.push(`${at} ${m[0]} is ${key}: ${near.trim()}`);
      }
      const invented = /בתרגיל|להמחשה|בדוי/.test(line); // an exercise that says its figures are made up
      for (const [re, key] of CONTEXT) if (!invented && re.test(line)) out.push(`${at} looks like ${key}: ${line.match(re)[0]}`);
      if (/[א-ת]/.test(line) && YEAR.test(line) && !YEARS_KEPT.some(([f, words]) => f === file && line.includes(words)))
        out.push(`${at} a year that will pass: ${line.trim().slice(0, 120)}`);
    });
  return out;
}
const SOURCES = fs
  .readdirSync(path.join(ROOT, 'src/js'), { recursive: true })
  .map((f) => f.replaceAll(path.sep, '/'))
  .filter((f) => f.endsWith('.js') && f !== 'lib/rates.js' && !NOT_CURRENT.includes(f));

test('no official figure is typed in a lesson, a question or a tool', () => {
  assert.ok(SOURCES.length > 70 && OFFICIAL.size > 80, `too little to check: ${SOURCES.length} files, ${OFFICIAL.size} figures`);
  assert.deepEqual(
    SOURCES.flatMap((f) => typed(f, read('src/js/' + f))),
    [],
  );
});

test('the scan catches a typed figure', () => {
  for (const line of [
    `'שכר המינימום הוא 6,443.85 ₪'`,
    `'נקודת זיכוי שווה 242 ₪ בחודש'`,
    `['242 ₪', '544 ₪'],`,
    `const all = wage * 0.185;`,
    `'מוסיפים 18% מע"מ למחיר'`,
    `'משלמים 25% מס על הרווח'`,
    `'הבנק מממן: מימון של עד 75%'`,
    `'ההחזר יכול להגיע עד 50% מההכנסה'`,
    `'בלי תיאום מס מנכים 47%'`,
    `'ב-2027 התקרה היא 300,000 ₪'`,
    `'מידע כללי, נכון לדצמבר 2026'`,
  ])
    assert.equal(typed('x.js', line).length > 0, true, line);
  assert.deepEqual(typed('x.js', `'נקודה שווה {{R:creditPoint}} ₪ ב-{{A:creditPoint}}' // 242 ₪`), []);
});

/* ---------- 2. placeholders ---------- */
const DICTS = Object.fromEntries(
  Object.entries({ en: 'dict', ar: 'ar', ru: 'ru', am: 'am' }).map(([l, f]) => [l, JSON.parse(read(`i18n/${f}.json`))]),
);
test('every placeholder is the same in all five languages, and known', () => {
  const names = (s) => (s.match(PLACE) || []).sort();
  let n = 0;
  for (const [lang, dict] of Object.entries(DICTS))
    for (const [he, tr] of Object.entries(dict)) {
      if (!he.includes('{{') && !tr.includes('{{')) continue;
      n++;
      assert.deepEqual(names(tr), names(he), `${lang}: ${he}`);
      assert.doesNotMatch(fillRates(tr), /\{\{|\}\}|undefined|NaN/, `${lang}: ${he}`);
    }
  assert.ok(n > 400, `only ${n} texts with placeholders`);
  for (const f of SOURCES) {
    for (const p of uncomment(read('src/js/' + f)).match(PLACE) || []) {
      const [, kind, key] = p.match(/\{\{(\w+)(?::(\w+))?\}\}/);
      const known = { R: RATES, M: RATES, E: RATES, A: RATES, C: RATE_EX }[kind];
      assert.ok(known ? known[key] : kind === 'Y' || p === '{{V}}' || p === '{{VY}}', `${f}: ${p} is unknown`);
      assert.notEqual(fillRates(p), '', `${f}: ${p} is empty`);
    }
  }
});

test('names of lessons and topics have no placeholders (they are not filled)', () => {
  for (const [id, t] of Object.entries(TOPICS))
    for (const s of [t.name, t.desc, ...t.lessons.map((l) => l.name)]) assert.ok(!s?.includes('{{'), `${id}: ${s}`);
});

const questions = (app) =>
  app.ALL.flatMap((l) => l.steps.filter((s) => s.t === 'q').map((s) => ({ at: `${l.id}: ${s.q}`, o: s.o })));
test('the options of every question stay different, today and after a yearly update', () => {
  // the same files, with every amount in RATES raised by 4% before the lessons are filled
  const code = `for (const r of Object.values(RATES)) {
    const up = (n) => Math.round(n * 104) / 100;
    if (r.f === '₪' && typeof r.v === 'number') r.v = up(r.v);
    if (r.f !== '%' && /^[\\d,.]+$/.test(r.v) && typeof r.v === 'string') r.v = up(parseNum(r.v)).toLocaleString('en-US');
    if (/^0% עד/.test(r.v)) r.v = r.v.replace(/[\\d,]{7,}/g, (n) => up(parseNum(n)).toLocaleString('en-US'));
  }
  RATES.tax.v = RATES.tax.v.map(([top, rate]) => [top * 1.04, rate]);`;
  const files = FILES.flatMap((f) => (f === 'lib/rate-examples.js' ? [{ code }, f] : [f]));
  const later = loadApp(files, NAMES, { S: {}, LANG: 'he' });
  for (const q of [...questions(APP), ...questions(later)]) assert.equal(new Set(q.o).size, q.o.length, `${q.at} ${q.o}`);
  // and the update is seen: no lesson still shows an old amount
  const shown = later.ALL.map((l) => JSON.stringify(l.steps)).join(' ');
  for (const old of ['6,443.85', '451.50', '1,978,745', '122,833', '83,641', '20,566', '544.50']) {
    assert.ok(JSON.stringify(ALL).includes(old), `${old} is not in the lessons today`);
    assert.ok(!shown.includes(old), `${old} is still shown after an update`);
  }
});

/* ---------- 3. worked examples ---------- */
test('worked examples: the results, worked out by hand from the 2026 figures', () => {
  const want = {
    // credit point 242
    ...{ pointYear: '2,904', points225: '544.50', points275: '665.50', tax600at225: '55.50', tax600at275: '0', unused180: '364.50' },
    ...{ brk1: '7,010', brk2: '10,060', brk3: '19,000' },
    ...{ brkP1: '10%', brkP2: '14%', brkP3: '20%', brkP4: '31%', brkP5: '35%', brkP6: '47%' },
    // 8,000: 7,010 × 10% + 990 × 14%, less 544.50
    ...{ t8a: '701', t8in: '990', t8b: '139', t8: '840', t8due: '296' },
    // 12,000: 701 + 3,050 × 14% + 1,940 × 20%
    ...{ t12a: '701', t12inB: '3,050', t12b: '427', t12inC: '1,940', t12c: '388', t12: '1,516', t12avg: '12.6%', t12more: '200', t12keep: '800' },
    // 10,000: 7,703 × 4.27% + 2,297 × 12.17%; tax 1,120 - 545 - 35% of 600; 10,000 - 600 - 608 - 365
    ...{ n10bl: '608', n10before: '1,120', n10points: '545', n10penCr: '210', n10tax: '365', n10net: '8,427' },
    // 115 and 3,500 × 12.17%
    ...{ phoneTax: '23', phoneBl: '14', carBl: '426', carAll: '1,511' },
    ...{ pen10: '600', pen10save: '650', pen10sev: '600', pen10emp: '1,250', pen10all: '1,850', pen15: '900' },
    ...{ pen8: '480', pen8save: '520', pen8sev: '480', pen8all: '1,480', pen8year: '17,760', pen2all: '370', pen2year: '4,440' },
    ...{ havraa5: '2,257.50', travel20: '452', minWage10h: '354', give1000: '350', give600: '210', pensionCredit: '2,850' },
    // 1,838 × 1.5, and × 1.15; 9,430 × 57.5%
    ...{ blFull: '2,757', blFull3: '3,171', pensionFree: '5,422' },
    // 500 a day: 207.5 × 80% + 103.75 × 50% + 103.75 × 45% + 85 × 30% = 290.06
    ...{ unempDay1: '551', unempDay2: '367', unemp500: '290' },
    // half of 13,769 × 4.45%, the rest of 10,000 × 12.55%
    ...{ halfAvg: '6,884.5', selfLow: '306.36', selfRest: '3,115.5', selfHigh: '391', selfAll: '697' },
    ...{ vatOn1000: '180', with1000: '1,180', with200: '236', gain15: '3,750', gain6: '1,500' },
    // 2,200,000 - 1,978,745 = 221,255 × 3.5%; as an additional home 8% of it all
    ...{ buyRate2: '3.5%', buyRate3: '5%', buyOver: '221,255', buyTax: '7,744', buyAdd: '176,000', buyAddCap: '6,055,070', buyAddHigh: '10%' },
    ...{ ltv1: '75%', ltv2: '70%', ltv3: '50%', own1: '25%', loan2m: '1,500,000', own2m: '500,000' },
    ...{ loan16: '1,200,000', own16: '400,000', loan19: '1,425,000', pay16: '8,000', mortYears: '30' },
    // 400,000 over 25 years: 2,280 a month at 4.75%, 2,516 at 5.75%
    primeUp: '240',
    // 11,308 - 7,000 = 4,308 exempt, 2,692 taxed at 31%; or 10% of 7,000
    ...{ rentFree: '4,308', rentTaxed: '2,692', rentTax: '835', rentFlat: '700' },
  };
  assert.deepEqual(Object.fromEntries(Object.entries(RATE_EX).map(([k, f]) => [k, f()])), want);
});

test('what the lessons assume around their examples is still true', () => {
  const top = RATES.tax.v.map((b) => b[0]),
    [low, high] = [rateNum('rentTaxExemptCap'), rateNum('rentTaxExemptMax')];
  const holds = {
    'a wage of 8,000 ends in the second bracket': top[0] < 8000 && 8000 < top[1],
    'a wage of 12,000, and 1,000 more, end in the third bracket': top[1] < 12000 && 13000 < top[2],
    '180 of tax is less than 2.25 credit points': 2.25 * RATES.creditPoint.v > 180,
    'tax of 600 is more than 2.25 credit points and less than 2.75': 2.25 * RATES.creditPoint.v < 600 && 600 < 2.75 * RATES.creditPoint.v,
    'travel costs 30 a day, more than the daily maximum': rateNum('travelDayMax') < 30,
    'a yearly turnover of 100,000 is under the exempt-dealer ceiling, 130,000 is over it': 100000 < rateNum('osekPaturCap') && rateNum('osekPaturCap') < 130000,
    'half the average wage is under 10,000': RATES.avgWage.v / 2 < 10000,
    'homes of 1,800,000 and 1,900,000 are exempt from purchase tax, 2,200,000 is in the next step':
      1900000 < rateNum('purchTaxSingleExempt') && rateNum('purchTaxSingleExempt') < 2200000 && 2200000 < rateNums('purchTaxSingle')[3],
    'a rent of 7,000 is between the two ceilings': low < 7000 && 7000 < high,
    'deposits of 30,000 and 20,000 are together under the yearly investment-fund ceiling': 50000 < RATES.gemelCap.v,
  };
  for (const [what, ok] of Object.entries(holds)) assert.ok(ok, `no longer true, rewrite the lesson: ${what}`);
});

test('figures that depend on each other agree in RATES', () => {
  const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.0051, `${what}: ${a} and ${b}`);
  near(RATES.prime.v, num(RATES.boiRate.v) + 1.5, 'prime = Bank of Israel rate + 1.5');
  near(rateNum('pensionTotal'), rateNum('pensionEmployee') + rateNum('pensionEmployerSave') + rateNum('pensionSeverance'), 'pension');
  near(rateNum('rentTaxExemptMax'), 2 * rateNum('rentTaxExemptCap'), 'rent: the ceiling is twice the exemption');
  near(rateNums('purchTaxSingle')[1], rateNum('purchTaxSingleExempt'), 'purchase tax: exempt up to');
  near(rateNums('purchTaxAdd')[0] / 100, rateNum('purchTaxAddLow'), 'purchase tax on another home');
  assert.match(RATES_V, /^20\d\d-(0[1-9]|1[0-2])$/);
});
