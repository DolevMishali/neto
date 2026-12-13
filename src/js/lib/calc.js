// Pure calculations (no DOM, no randomness): income tax, future value, loan payment, retirement age.
// Unit-tested in tests/unit/calc.test.mjs; window.NETO.calc exposes them to the e2e tests.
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
  const credit = Math.min(before, Math.max(0, +pts || 0) * RATES.creditPoint.v),
    tax = before - credit;
  return { g, rows, before, credit, tax, marg, avg: g ? tax / g : 0 };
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
// Tax-refund window for a salaried employee: the RATES.refundYears.v tax years before this one.
// The oldest of them can be claimed only until Dec 31 of the current year; soon = in its last two months.
// now: a Date.
function refundWindow(now) {
  const y = now.getFullYear(),
    back = RATES.refundYears.v,
    years = [];
  for (let i = back; i >= 1; i--) years.push(y - i);
  const today = new Date(y, now.getMonth(), now.getDate()),
    daysLeft = Math.round((new Date(y, 11, 31) - today) / 864e5);
  return { years, oldest: years[0], lastDay: `31.12.${y}`, daysLeft, soon: daysLeft <= 60 };
}
