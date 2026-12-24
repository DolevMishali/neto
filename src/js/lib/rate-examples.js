// Worked examples whose arithmetic depends on an official figure: lesson text names each result as {{C:key}}.
/* The invented amounts (a wage of 10,000, a home of 2,000,000) are written in the lesson and repeated here;
   everything official is read from RATES, so an example, its answer options and its explanation follow an
   update together. tests/unit/rates-text.test.mjs checks the results by hand and what each example assumes
   (for instance, that a wage of 12,000 still ends in the third tax bracket). */
// a RATES figure as a number; a percent as a fraction: rateNum('vatRate') = 0.18
function rateNum(k) {
  const v = RATES[k].v;
  if (typeof v === 'number') return v;
  const n = parseNum(v);
  return /^[\d.,]+%/.test(v) ? n / 100 : n;
}
// the figures in a display text such as "0% up to 1,978,745 · 3.5% up to ...", in order and in any language
const rateNums = (k) => (RATES[k].v.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(parseNum);
const pct = (x) => +(x * 100).toFixed(2) + '%';
const ils = (x) => (Number.isInteger(agorot(x) / 100) ? nf0(x) : nf(agorot(x) / 100)); // agorot only when there are any
const to10 = (x) => nf0(Math.round(x / 10) * 10);
const taxPart = (gross, i) => incomeTax(gross, 0).rows[i];
// daily unemployment benefit from age 28 for an average daily wage w: 80%, 50%, 45% and 30% of its parts,
// split at half, three quarters and all of the basic amount
function unempDaily(w) {
  const b = rateNum('unempBase');
  let prev = 0,
    sum = 0;
  for (const [top, r] of [
    [b / 2, 0.8],
    [b * 0.75, 0.5],
    [b, 0.45],
    [b * 5, 0.3],
  ]) {
    sum += Math.max(0, Math.min(w, top) - prev) * r;
    prev = top;
  }
  return Math.min(sum, rateNum('unempMaxDay1'));
}
// monthly wage of 10,000 with 2.25 credit points and pension on all of it, in whole shekels as the lesson shows it
function net10k() {
  const pen = Math.round(10000 * rateNum('pensionEmployee')),
    b = blEmployee(10000),
    bl = Math.round(b.bl + b.health),
    before = Math.round(incomeTax(10000, 0).before),
    points = Math.round(2.25 * RATES.creditPoint.v),
    // 35% credit on the employee's pension deposit, up to the yearly ceiling
    penCr = Math.round(0.35 * Math.min(pen, rateNum('pensionCreditCap') / 12)),
    tax = Math.max(0, before - points - penCr);
  return { pen, bl, before, points, penCr, tax, net: 10000 - pen - bl - tax };
}
const RATE_EX = {
  // credit points
  pointYear: () => ils(12 * RATES.creditPoint.v),
  points225: () => nf(2.25 * RATES.creditPoint.v),
  points275: () => nf(2.75 * RATES.creditPoint.v),
  tax600at225: () => ils(Math.max(0, 600 - 2.25 * RATES.creditPoint.v)),
  tax600at275: () => ils(Math.max(0, 600 - 2.75 * RATES.creditPoint.v)),
  unused180: () => nf(2.25 * RATES.creditPoint.v - 180),
  // income tax brackets: ceilings and rates
  brk1: () => nf0(RATES.tax.v[0][0]),
  brk2: () => nf0(RATES.tax.v[1][0]),
  brk3: () => nf0(RATES.tax.v[2][0]),
  brkP1: () => pct(RATES.tax.v[0][1]),
  brkP2: () => pct(RATES.tax.v[1][1]),
  brkP3: () => pct(RATES.tax.v[2][1]),
  brkP4: () => pct(RATES.tax.v[3][1]),
  brkP5: () => pct(RATES.tax.v[4][1]),
  brkP6: () => pct(RATES.tax.v[5][1]),
  // a wage of 8,000
  t8a: () => nf0(taxPart(8000, 0).tax),
  t8in: () => nf0(taxPart(8000, 1).inB),
  t8b: () => nf0(taxPart(8000, 1).tax),
  t8: () => nf0(incomeTax(8000, 0).before),
  t8due: () => nf0(Math.round(incomeTax(8000, 0).before) - 2.25 * RATES.creditPoint.v),
  // a taxable income of 12,000
  t12a: () => nf0(taxPart(12000, 0).tax),
  t12inB: () => nf0(taxPart(12000, 1).inB),
  t12b: () => nf0(taxPart(12000, 1).tax),
  t12inC: () => nf0(taxPart(12000, 2).inB),
  t12c: () => nf0(taxPart(12000, 2).tax),
  t12: () => nf0(incomeTax(12000, 0).before),
  t12avg: () => (incomeTax(12000, 0).avg * 100).toFixed(1) + '%',
  t12more: () => nf0(1000 * incomeTax(12000, 0).marg),
  t12keep: () => nf0(1000 * (1 - incomeTax(12000, 0).marg)),
  // net of 10,000
  n10bl: () => nf0(net10k().bl),
  n10before: () => nf0(net10k().before),
  n10points: () => nf0(net10k().points),
  n10penCr: () => nf0(net10k().penCr),
  n10tax: () => nf0(net10k().tax),
  n10net: () => nf0(net10k().net),
  // benefits in kind: phone (taxed at 20%) and a car worth 3,500 (taxed at 31%, 1,085)
  phoneTax: () => nf0(0.2 * rateNum('phoneBenefit')),
  phoneBl: () => nf0(rateNum('phoneBenefit') * (RATES.blEmpFull.v[0] + RATES.blEmpFull.v[1])),
  carBl: () => nf0(3500 * (RATES.blEmpFull.v[0] + RATES.blEmpFull.v[1])),
  carAll: () => nf0(1085 + Math.round(3500 * (RATES.blEmpFull.v[0] + RATES.blEmpFull.v[1]))),
  // pension deposits on 10,000 and on 8,000
  pen10: () => nf0(10000 * rateNum('pensionEmployee')),
  pen10save: () => nf0(10000 * rateNum('pensionEmployerSave')),
  pen10sev: () => nf0(10000 * rateNum('pensionSeverance')),
  pen10emp: () => nf0(10000 * (rateNum('pensionEmployerSave') + rateNum('pensionSeverance'))),
  pen10all: () => nf0(10000 * rateNum('pensionTotal')),
  pen15: () => nf0(15000 * rateNum('pensionEmployee')),
  pen8: () => nf0(8000 * rateNum('pensionEmployee')),
  pen8save: () => nf0(8000 * rateNum('pensionEmployerSave')),
  pen8sev: () => nf0(8000 * rateNum('pensionSeverance')),
  pen8all: () => nf0(8000 * rateNum('pensionTotal')),
  pen8year: () => nf0(12 * 8000 * rateNum('pensionTotal')),
  pen2all: () => nf0(2000 * rateNum('pensionTotal')),
  pen2year: () => nf0(12 * 2000 * rateNum('pensionTotal')),
  // work: recreation pay, travel, minimum wage, tax credits
  havraa5: () => nf(5 * rateNum('havraaDay')),
  travel20: () => ils(20 * rateNum('travelDayMax')),
  minWage10h: () => ils(10 * RATES.minWageHour.v),
  give1000: () => nf0(1000 * rateNum('donationCreditRate')),
  give600: () => nf0(600 * rateNum('donationCreditRate')),
  pensionCredit: () => to10(0.35 * rateNum('pensionCreditCap')),
  // old-age allowance with full seniority (+50%), and after three years of deferral (+5% each)
  blFull: () => nf0(1.5 * RATES.blSenior.v),
  blFull3: () => nf0(1.5 * RATES.blSenior.v * 1.15),
  pensionFree: () => nf0(RATES.pensionCap.v * RATES.pensionExempt.v),
  // unemployment
  unempDay1: () => nf0(rateNum('unempMaxDay1')),
  unempDay2: () => nf0(rateNum('unempMaxDay2')),
  unemp500: () => to10(unempDaily(500)),
  // self-employed: mandatory pension on 10,000 (4.45% up to half the average wage, 12.55% above it), VAT
  halfAvg: () => (RATES.avgWage.v / 2).toLocaleString('he-IL', { maximumFractionDigits: 2 }),
  selfLow: () => nf((0.0445 * RATES.avgWage.v) / 2),
  selfRest: () => (10000 - RATES.avgWage.v / 2).toLocaleString('he-IL', { maximumFractionDigits: 2 }),
  selfHigh: () => nf0(0.1255 * (10000 - RATES.avgWage.v / 2)),
  selfAll: () => nf0((0.0445 * RATES.avgWage.v) / 2 + 0.1255 * (10000 - RATES.avgWage.v / 2)),
  vatOn1000: () => ils(1000 * rateNum('vatRate')),
  with1000: () => ils(1000 * (1 + rateNum('vatRate'))),
  with200: () => ils(200 * (1 + rateNum('vatRate'))),
  // capital gains tax on 15,000 and on 6,000
  gain15: () => nf0(15000 * rateNum('capitalGainsTax')),
  gain6: () => nf0(6000 * rateNum('capitalGainsTax')),
  // purchase tax: an only home at 2,200,000, the same home as an additional one
  buyRate2: () => rateNums('purchTaxSingle')[2] + '%',
  buyRate3: () => rateNums('purchTaxSingle')[4] + '%',
  buyOver: () => nf0(2200000 - rateNum('purchTaxSingleExempt')),
  buyTax: () => nf0(((2200000 - rateNum('purchTaxSingleExempt')) * rateNums('purchTaxSingle')[2]) / 100),
  buyAdd: () => nf0(2200000 * rateNum('purchTaxAddLow')),
  buyAddCap: () => nf0(rateNums('purchTaxAdd')[1]),
  buyAddHigh: () => rateNums('purchTaxAdd')[2] + '%',
  // mortgage: maximum funding (only, replacement, investment home), what it means in shekels, payment ratio
  ltv1: () => pct(RATES.ltv.v[0]),
  ltv2: () => pct(RATES.ltv.v[1]),
  ltv3: () => pct(RATES.ltv.v[2]),
  own1: () => pct(1 - RATES.ltv.v[0]),
  loan2m: () => nf0(2000000 * RATES.ltv.v[0]),
  own2m: () => nf0(2000000 * (1 - RATES.ltv.v[0])),
  loan16: () => nf0(1600000 * RATES.ltv.v[0]),
  own16: () => nf0(1600000 * (1 - RATES.ltv.v[0])),
  loan19: () => nf0(1900000 * RATES.ltv.v[0]),
  pay16: () => nf0(16000 * rateNum('ptiMax')),
  mortYears: () => String(rateNum('mortMaxYears')),
  // 400,000 over 25 years at the prime rate, and one point more
  primeUp: () =>
    to10(payment(400000, (RATES.prime.v + 1) / 1200, 300) - payment(400000, RATES.prime.v / 1200, 300)),
  // rent of 7,000 between the exemption ceiling and the upper limit
  rentFree: () => nf0(rateNum('rentTaxExemptMax') - 7000),
  rentTaxed: () => nf0(7000 - (rateNum('rentTaxExemptMax') - 7000)),
  rentTax: () => nf0((7000 - (rateNum('rentTaxExemptMax') - 7000)) * RATES.tax.v[3][1]),
  rentFlat: () => nf0(7000 * rateNum('rentTaxFlat')),
};
