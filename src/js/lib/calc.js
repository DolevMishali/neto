// Pure calculations (no DOM, no randomness): income tax, future value, loan payment, retirement age.
// Unit-tested in tests/unit/calc.test.mjs; window.NETO.calc exposes them to the e2e tests.
// parse a typed or extracted number ("12,500 ₪" -> 12500); null when empty or not a number.
// A comma is a thousands separator ("1,234", "12,500") unless it is the last comma, nothing but
// 1-2 digits follow it and there is no decimal point: then it is a decimal comma ("4,4" -> 4.4,
// "12,34" -> 12.34), as many people type a rate in Hebrew, Russian or Amharic.
function parseNum(x) {
  if (x == null || x === '') return null;
  let s = String(x).replace(/[\s₪]/g, '');
  const m = !s.includes('.') && s.match(/^(-?[\d,]*\d),(\d{1,2})(?!\d)/);
  s = m ? m[1].replace(/,/g, '') + '.' + m[2] + s.slice(m[0].length) : s.replace(/,/g, '');
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}
// monthly income tax on income from work: bracket by bracket, then credit points (never below zero)
function incomeTax(gross, pts) {
  const g = Math.max(0, +gross || 0),
    rows = [];
  let prev = 0,
    before = 0,
    marg = 0;
  for (const [top, r] of RATES.tax.v) {
    const inB = Math.max(0, Math.min(g, top) - prev);
    rows.push({ from: prev, to: top, r, inB, tax: inB * r });
    before += inB * r;
    if (g > prev) marg = r;
    prev = top;
  }
  // credit points only reduce tax that exists: avail is their full value, credit the part used
  const avail = Math.max(0, +pts || 0) * RATES.creditPoint.v,
    credit = Math.min(before, avail),
    tax = before - credit;
  return { g, rows, before, avail, credit, tax, marg, avg: g ? tax / g : 0 };
}
// future value: lump sum plus a monthly deposit, compounded monthly at annual rate r, for y years
function fv(l, m, r, y) {
  let b = l;
  const mr = r / 12;
  for (let i = 0; i < Math.round(y * 12); i++) b = b * (1 + mr) + m;
  return b;
}
// fixed monthly payment (Spitzer / annuity) on a loan at monthly rate mr over n months
function payment(loan, mr, n) {
  if (!(loan > 0) || !(n > 0)) return 0;
  return mr ? (loan * mr) / (1 - Math.pow(1 + mr, -n)) : loan / n;
}
// legal retirement age in years: men 67; women 62, rising by birth year to 65 for 1970 and later
function legalAge(g, by) {
  if (g === 'm') return 67;
  if (by <= 1959) return 62;
  if (by === 1960) return 62 + 4 / 12;
  if (by === 1961) return 62 + 8 / 12;
  return Math.min(65, 63 + (by - 1962) * 0.25);
}
// Today's date in Israel (Asia/Jerusalem) as a local midnight Date: tax deadlines are Israeli dates,
// so a phone set to another time zone must not see a year close early or late. d: the current instant.
function ilToday(d = new Date()) {
  try {
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jerusalem',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(d))
      p[x.type] = +x.value;
    return new Date(p.year, p.month - 1, p.day);
  } catch {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
}
// Tax-refund window for a salaried employee: the RATES.refundYears.v tax years before this one.
// The oldest of them can be claimed only until Dec 31 of the current year; soon = in its last two months.
// now: a Date.
function refundWindow(now) {
  const y = now.getFullYear(),
    back = RATES.refundYears.v,
    years = [];
  for (let i = back; i >= 1; i--) years.push(y - i);
  const today = new Date(y, now.getMonth(), now.getDate()),
    daysLeft = Math.round((+new Date(y, 11, 31) - +today) / 864e5);
  return { years, oldest: years[0], lastDay: `31.12.${y}`, daysLeft, soon: daysLeft <= 60 };
}

// Money as integer agorot, so sums of shekel amounts with agorot do not drift (9,820.88 - 1,712.66).
const agorot = (x) => Math.round(x * 100);
// Payslip arithmetic check: rebuild net from gross and the deductions entered (all in shekels).
// diff = reported net - rebuilt net (null when no net was reported). Only the arithmetic:
// it says nothing about whether each deduction is right.
// Employee national insurance and health insurance for one month, for an employee aged 18 to
// retirement age with one employer: the reduced rate up to RATES.blLow, the full rate up to
// RATES.blMax, nothing above. w = wages subject to contributions. Amounts rounded to agorot.
function blEmployee(w) {
  const low = Math.min(Math.max(w, 0), RATES.blLow.v),
    full = Math.max(0, Math.min(w, RATES.blMax.v) - RATES.blLow.v);
  const [nl, hl] = RATES.blEmpLow.v,
    [nf2, hf] = RATES.blEmpFull.v;
  return { bl: agorot(low * nl + full * nf2) / 100, health: agorot(low * hl + full * hf) / 100 };
}

function slipRecon(gross, deds, net) {
  const rebuilt = agorot(gross) - deds.reduce((a, d) => a + agorot(+d || 0), 0);
  return { rebuilt: rebuilt / 100, diff: net == null ? null : (agorot(net) - rebuilt) / 100 };
}
// Learning model only (not Israeli tax rules): a benefit worth v is taxed at one flat rate r,
// and so is the cash gross-up g paid to cover it. The net change is g - r * (v + g).
// Finds the smallest g in agorot that brings the net change to >= 0, limited by cap (null = none).
// Returns { need, paid, gap }: the full gross-up needed, what the cap allows, and the loss left.
function grossUpFlat(v, r, cap = null) {
  if (!(v >= 0) || !(r >= 0 && r < 1)) return null;
  const V = agorot(v),
    change = (G) => G - r * (V + G); // in agorot; increases with G because r < 1
  let lo = 0,
    hi = Math.ceil((r * V) / (1 - r)) + 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (change(mid) >= -1e-9) hi = mid;
    else lo = mid + 1;
  }
  const paid = cap == null ? lo : Math.min(lo, agorot(cap));
  return { need: lo / 100, paid: paid / 100, gap: Math.round(Math.max(0, -change(paid))) / 100 };
}
