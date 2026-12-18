// Unit tests for the pure calculators in src/js/lib/calc.js, against hand-computed values.
// Run: npm run test:unit
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const { RATES, incomeTax, parseNum, fv, payment, legalAge, refundWindow } = loadApp(
  ['lib/rates.js', 'lib/calc.js'],
  ['RATES', 'incomeTax', 'parseNum', 'fv', 'payment', 'legalAge', 'refundWindow'],
);
const near = (actual, expected, eps = 0.01) =>
  assert.ok(Math.abs(actual - expected) <= eps, `expected ${expected}, got ${actual}`);

describe('incomeTax (monthly, 2026 brackets)', () => {
  it('uses the 2026 bracket table and credit point', () => {
    assert.deepEqual(JSON.parse(JSON.stringify(RATES.tax.v.slice(0, 2))), [
      [7010, 0.1],
      [10060, 0.14],
    ]);
    assert.equal(RATES.creditPoint.v, 242);
  });
  it('taxes bracket by bracket, then subtracts credit points', () => {
    // 7,010 x 10% + 2,990 x 14% = 1,119.60; 2.25 points x 242 = 544.50
    const r = incomeTax(10000, 2.25);
    near(r.before, 1119.6);
    near(r.credit, 544.5);
    near(r.tax, 575.1);
    assert.equal(r.marg, 0.14);
    near(r.avg, 0.05751, 1e-5);
  });
  it('never goes below zero: credit is capped at the tax', () => {
    const r = incomeTax(5000, 2.25); // 500 tax, 544.50 credit
    near(r.credit, 500);
    assert.equal(r.tax, 0);
  });
  it('handles zero, negative and non-numeric input', () => {
    for (const g of [0, -100, 'abc', undefined]) assert.equal(incomeTax(g, 2.25).tax, 0);
    assert.equal(incomeTax(0, 2.25).avg, 0);
  });
  it('rows add up to the tax before credits', () => {
    const r = incomeTax(30000, 0);
    near(
      r.rows.reduce((s, x) => s + x.tax, 0),
      r.before,
    );
    near(
      r.rows.reduce((s, x) => s + x.inB, 0),
      30000,
    );
  });
  it('top marginal rate includes the 3% surtax', () => {
    assert.equal(incomeTax(70000, 2.25).marg, 0.5);
    assert.equal(incomeTax(50000, 2.25).marg, 0.47);
  });
  it('is non-decreasing in gross pay', () => {
    let prev = -1;
    for (let g = 0; g <= 80000; g += 250) {
      const t = incomeTax(g, 2.25).tax;
      assert.ok(t >= prev, `tax dropped at ${g}`);
      prev = t;
    }
  });
});

describe('fv (monthly compounding)', () => {
  it('returns the inputs when the rate is zero', () => {
    assert.equal(fv(1000, 0, 0, 10), 1000);
    assert.equal(fv(0, 100, 0, 1), 1200);
    assert.equal(fv(0, 0, 0.05, 30), 0);
  });
  it('compounds a lump sum monthly', () => {
    near(fv(1000, 0, 0.12, 1), 1000 * 1.01 ** 12); // 1,126.83
  });
  it('matches the annuity formula for monthly deposits', () => {
    const mr = 0.06 / 12,
      n = 240;
    near(fv(0, 500, 0.06, 20), (500 * ((1 + mr) ** n - 1)) / mr); // ~231,020.45
  });
});

describe('payment (fixed monthly loan payment)', () => {
  it('matches the standard annuity figure', () => {
    near(payment(1_000_000, 0.05 / 12, 360), 5368.22); // 1M at 5% over 30 years
  });
  it('splits evenly at zero interest', () => {
    assert.equal(payment(1200, 0, 12), 100);
  });
  it('is zero with no loan or no term', () => {
    assert.equal(payment(0, 0.004, 360), 0);
    assert.equal(payment(-5, 0.004, 360), 0);
    assert.equal(payment(1000, 0.004, 0), 0);
  });
  it('pays the loan off exactly', () => {
    const loan = 800_000,
      mr = 0.053 / 12,
      n = 300,
      p = payment(loan, mr, n);
    let b = loan;
    for (let i = 0; i < n; i++) b = b * (1 + mr) - p;
    near(b, 0, 1e-4);
  });
});

describe('legalAge (retirement age by sex and birth year)', () => {
  it('men retire at 67', () => {
    for (const by of [1950, 1965, 1990]) assert.equal(legalAge('m', by), 67);
  });
  it('women: 62 up to 1959, rising to 65 for 1970 and later', () => {
    assert.equal(legalAge('f', 1955), 62);
    assert.equal(legalAge('f', 1959), 62);
    near(legalAge('f', 1960), 62 + 4 / 12, 1e-9);
    near(legalAge('f', 1961), 62 + 8 / 12, 1e-9);
    assert.equal(legalAge('f', 1962), 63);
    assert.equal(legalAge('f', 1966), 64);
    assert.equal(legalAge('f', 1970), 65);
    assert.equal(legalAge('f', 1985), 65);
  });
  it('never decreases with birth year', () => {
    let prev = 0;
    for (let by = 1950; by <= 2000; by++) {
      assert.ok(legalAge('f', by) >= prev);
      prev = legalAge('f', by);
    }
  });
});

describe('refundWindow (tax refund: 6 tax years back)', () => {
  it('in December 2026 the open years are 2020-2025 and 2020 is closing', () => {
    const w = refundWindow(new Date(2026, 11, 13));
    assert.deepEqual([...w.years], [2020, 2021, 2022, 2023, 2024, 2025]);
    assert.equal(w.oldest, 2020);
    assert.equal(w.lastDay, '31.12.2026');
    assert.equal(w.daysLeft, 18);
    assert.equal(w.soon, true);
  });
  it('counts down to zero on the last day, whatever the time of day', () => {
    assert.equal(refundWindow(new Date(2026, 11, 30, 23, 59)).daysLeft, 1);
    assert.equal(refundWindow(new Date(2026, 11, 31, 0, 1)).daysLeft, 0);
    assert.equal(refundWindow(new Date(2026, 11, 31, 23, 59)).daysLeft, 0);
  });
  it('rolls over in January and is not "soon" until November', () => {
    const w = refundWindow(new Date(2027, 0, 1));
    assert.equal(w.oldest, 2021);
    assert.equal(w.years.at(-1), 2026);
    assert.equal(w.soon, false);
    assert.equal(refundWindow(new Date(2027, 9, 31)).soon, false);
    assert.equal(refundWindow(new Date(2027, 10, 1)).soon, true);
  });
});

describe('blEmployee (Bituach Leumi rates for salaried employees, 2026)', () => {
  const { blEmployee } = loadApp(['lib/rates.js', 'lib/calc.js'], ['blEmployee']);
  it('below the reduced-rate threshold: 1.04% and 3.23%', () => {
    // 5,000 x 1.04% = 52.00; 5,000 x 3.23% = 161.50
    assert.deepEqual({ ...blEmployee(5000) }, { bl: 52, health: 161.5 });
  });
  it('above the threshold: the part over 7,703 at 7% and 5.17%', () => {
    // 7,703 x 1.04% = 80.1112; 2,297 x 7% = 160.79 -> 240.90
    // 7,703 x 3.23% = 248.8069; 2,297 x 5.17% = 118.7549 -> 367.56
    assert.deepEqual({ ...blEmployee(10000) }, { bl: 240.9, health: 367.56 });
  });
  it('nothing above the maximum insurable income of 51,910', () => {
    assert.deepEqual({ ...blEmployee(80000) }, { ...blEmployee(51910) });
    // 7,703 x 1.04% + 44,207 x 7% = 80.1112 + 3,094.49 = 3,174.60
    assert.equal(blEmployee(51910).bl, 3174.6);
  });
});

describe('parseNum (typed and extracted numbers)', () => {
  it('reads thousands separators, shekel signs and spaces', () => {
    assert.equal(parseNum('12,500 ₪'), 12500);
    assert.equal(parseNum('1,234'), 1234);
    assert.equal(parseNum('1,234,567'), 1234567);
    assert.equal(parseNum('8,428.00'), 8428);
    assert.equal(parseNum(' 9 000 '), 9000);
    assert.equal(parseNum(6443.85), 6443.85);
  });
  it('reads a final comma with 1-2 digits as a decimal comma', () => {
    assert.equal(parseNum('4,4'), 4.4);
    assert.equal(parseNum('4,4%'), 4.4);
    assert.equal(parseNum('12,34'), 12.34);
    assert.equal(parseNum('0,5'), 0.5);
    assert.equal(parseNum('-1,25'), -1.25);
    assert.equal(parseNum('1,234,56'), 1234.56);
  });
  it('keeps a dot as the decimal point', () => {
    assert.equal(parseNum('4.4'), 4.4);
    assert.equal(parseNum('1,234.5'), 1234.5);
  });
  it('returns null for empty or non-numbers', () => {
    assert.equal(parseNum(''), null);
    assert.equal(parseNum(null), null);
    assert.equal(parseNum(undefined), null);
    assert.equal(parseNum('abc'), null);
    assert.equal(parseNum('₪'), null);
  });
});
