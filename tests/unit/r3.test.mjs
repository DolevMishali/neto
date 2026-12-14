// Acceptance cases from the round-3 roadmap (NETO_Claude_Roadmap.md, "מטריצת קבלה מינימלית").
// Every expected value is computed by hand in the comment next to it, not with the code under test.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const L = loadApp(
  ['lib/rates.js', 'lib/calc.js', 'lib/ledger.js'],
  [
    'incomeTax',
    'refundWindow',
    'ilToday',
    'slipRecon',
    'grossUpFlat',
    'splitPay',
    'slipBuild',
    'rateOf',
    'leaveClose',
    'flowLow',
    'cardMatch',
    'overdraftCost',
  ],
);
const plain = (x) => JSON.parse(JSON.stringify(x));

describe('payslip arithmetic', () => {
  it('site sample: 9,820.88 - (361+228.36+358.30+540+225 = 1,712.66) = 8,108.22, difference 0', () => {
    assert.deepEqual(plain(L.slipRecon(9820.88, [361, 228.36, 358.3, 540, 225], 8108.22)), {
      rebuilt: 8108.22,
      diff: 0,
    });
  });
  it('difference is reported minus rebuilt, with its sign', () => {
    assert.equal(L.slipRecon(10000, [1000], 8900).diff, -100); // 8,900 - 9,000
    assert.equal(L.slipRecon(10000, [1000], 9000.01).diff, 0.01);
  });
  it('empty, zero and negative are three different states', () => {
    assert.equal(L.slipRecon(10000, [1000], null).diff, null); // no net: unknown
    assert.equal(L.slipRecon(10000, [1000], 0).diff, -9000); // 0 is a value
    assert.equal(L.slipRecon(10000, [1000, -200], 9200).diff, 0); // a negative line adds back
  });
});

describe('split pay and payslip lines', () => {
  it('15,000 including 3,000 global: base 12,000, cash stays 15,000 (not 18,000)', () => {
    assert.deepEqual(plain(L.splitPay(15000, 3000, true)), { base: 12000, cash: 15000 });
  });
  it('15,000 base plus 3,000: cash 18,000', () => {
    assert.deepEqual(plain(L.splitPay(15000, 3000, false)), { base: 15000, cash: 18000 });
  });
  it('not known whether the global is included: no answer', () => {
    assert.equal(L.splitPay(15000, 3000, null), null);
  });
  it('15,000 cash, 3,000 taxable benefit, 400 from net, 3,000 deductions: tax base 18,000, bank 11,600', () => {
    // bank = 15,000 - 3,000 - 400 = 11,600; taxed = 15,000 + 3,000 = 18,000
    const r = L.slipBuild([
      { kind: 'cash', amount: 15000 },
      { kind: 'benefit', amount: 3000 },
      { kind: 'netShare', amount: 400 },
      { kind: 'deduction', amount: 3000 },
    ]);
    assert.equal(r.bank, 11600);
    assert.equal(r.taxBase, 18000);
  });
  it('an unknown amount leaves the totals that depend on it unknown', () => {
    const r = L.slipBuild([
      { kind: 'cash', amount: 15000 },
      { kind: 'netShare', amount: null },
    ]);
    assert.equal(r.bank, null);
    assert.equal(r.taxBase, 15000); // the unknown line does not affect the tax base
    assert.equal(r.unknown, 1);
  });
});

describe('deposit rate', () => {
  it('720 employee deduction, base missing: rate cannot be checked', () => {
    assert.equal(L.rateOf(720, null), null);
  });
  it('base 12,000: 6% (720 / 12,000)', () => {
    assert.equal(L.rateOf(720, 12000), 0.06);
  });
});

describe('leave balance', () => {
  it('opening 8 + accrued 1.5 - used 2 + correction -0.5 = 7', () => {
    assert.equal(L.leaveClose({ open: 8, accrued: 1.5, used: 2, adj: [-0.5], unit: 'day' }), 7);
  });
  it('days against hours: blocked', () => {
    assert.equal(L.leaveClose({ open: 8, accrued: 1.5, used: 2, unit: 'day', units: ['hour'] }), null);
  });
});

describe('credit points', () => {
  it('tax before credit 180, credit available 544.50: only 180 is used', () => {
    // 1,800 a month is all in the 10% bracket: 180 before credit; 2.25 x 242 = 544.50
    const R = L.incomeTax(1800, 2.25);
    assert.equal(R.before, 180);
    assert.equal(R.avail, 544.5);
    assert.equal(R.credit, 180);
    assert.equal(R.tax, 0);
  });
});

describe('gross-up (learning model, flat 20%)', () => {
  it('benefit 1,000: loss 200 without gross-up; 250 covers it exactly', () => {
    // 250 - 0.2 x (1,000 + 250) = 0
    assert.deepEqual(plain(L.grossUpFlat(1000, 0.2)), { need: 250, paid: 250, gap: 0 });
  });
  it('cap 200: a gap of 40 is left', () => {
    // 200 - 0.2 x 1,200 = -40
    assert.deepEqual(plain(L.grossUpFlat(1000, 0.2, 200)), { need: 250, paid: 200, gap: 40 });
  });
  it('benefit 500: 125', () => {
    assert.equal(L.grossUpFlat(500, 0.2).need, 125); // 125 - 0.2 x 625 = 0
  });
  it('one agora less does not cover', () => {
    assert.ok(L.grossUpFlat(1000, 0.2, 249.99).gap > 0);
  });
  it('rejects a rate of 100% or more', () => {
    assert.equal(L.grossUpFlat(1000, 1), null);
  });
});

describe('cash flow and card charges', () => {
  it('opening 500, -900 on day 2, +1,500 on day 5: low -400 on day 2, close 1,100', () => {
    assert.deepEqual(
      plain(
        L.flowLow(500, [
          { day: 5, amount: 1500 },
          { day: 2, amount: -900 },
        ]),
      ),
      { low: -400, lowDay: 2, close: 1100 },
    );
  });
  it('bank charge 600 for 420 + 180: spent 600 and out 600, counted once', () => {
    assert.deepEqual(plain(L.cardMatch([420, 180], 600)), { spent: 600, out: 600, left: 0 });
  });
  it('purchase 300 and a refund of 50 in the same period: 250', () => {
    assert.equal(L.cardMatch([300, -50], 250).spent, 250);
  });
});

describe('overdraft cost', () => {
  it('3,650 for 10 days at 10% on a 365-day basis: 10 (1 a day)', () => {
    assert.equal(L.overdraftCost(-3650, 0.1, 10), 10);
  });
  it('5 days on 3,650 and 5 days on 7,300: 5 + 10 = 15', () => {
    assert.equal(L.overdraftCost(3650, 0.1, 5) + L.overdraftCost(7300, 0.1, 5), 15);
  });
});

describe('Israel date for deadlines', () => {
  it('23:30 on Dec 31 in Israel is still Dec 31; 00:30 is already Jan 1', () => {
    // Israel is UTC+2 in winter
    const a = L.ilToday(new Date('2026-12-31T21:30:00Z')),
      b = L.ilToday(new Date('2026-12-31T22:30:00Z'));
    assert.deepEqual([a.getFullYear(), a.getMonth(), a.getDate()], [2026, 11, 31]);
    assert.deepEqual([b.getFullYear(), b.getMonth(), b.getDate()], [2027, 0, 1]);
    assert.equal(L.refundWindow(a).oldest, 2020);
    assert.equal(L.refundWindow(b).oldest, 2021); // 2020 has closed: no reminder for it
  });
});

describe('extra payslip lines', () => {
  const X = loadApp(
    ['lib/rates.js', 'lib/calc.js', 'lib/ledger.js'],
    ['extraEffect', 'slipRebuild', 'globalCheck', 'penCheck'],
  );
  it('a payment outside the gross adds to the bank; inside it, nothing', () => {
    assert.equal(X.extraEffect({ kind: 'pay', amount: 100, inGross: false }), 100);
    assert.equal(X.extraEffect({ kind: 'pay', amount: 100, inGross: true }), 0);
  });
  it('a benefit value inside the gross is not money: it comes off', () => {
    assert.equal(X.extraEffect({ kind: 'benefit', amount: 300, inGross: true }), -300);
    assert.equal(X.extraEffect({ kind: 'benefit', amount: 300, inGross: false }), 0);
  });
  it('unclear, unknown inclusion or an empty amount: unknown, never 0', () => {
    assert.equal(X.extraEffect({ kind: 'unclear', amount: 50 }), null);
    assert.equal(X.extraEffect({ kind: 'pay', amount: 50, inGross: null }), null);
    assert.equal(X.extraEffect({ kind: 'ded', amount: null }), null);
  });
  it('rebuilds the net: 8,152.88 + 100 refund - 50 committee fee = 8,202.88', () => {
    const r = X.slipRebuild(8152.88, [
      { kind: 'pay', amount: 100, inGross: false },
      { kind: 'ded', amount: 50 },
    ]);
    assert.equal(r.net, 8202.88);
    assert.equal(r.blockers.length, 0);
  });
  it('an unclear line keeps the total open and is listed', () => {
    const r = X.slipRebuild(8152.88, [{ label: 'ש.נ.', kind: 'unclear', amount: 50 }]);
    assert.equal(r.net, null);
    assert.equal(r.blockers[0].label, 'ש.נ.');
  });
  it('global included in 15,000; payslip 12,000 + 3,000: matched', () => {
    const g = X.globalCheck(15000, 3000, true, 12000, 3000);
    assert.equal(g.state, 'matched');
    assert.equal(g.exp.base, 12000);
  });
  it('global included in 15,000 but the payslip has 15,000 + 3,000: a 3,000 difference (entered twice?)', () => {
    const g = X.globalCheck(15000, 3000, true, 15000, 3000);
    assert.equal(g.state, 'difference');
    assert.equal(g.delta, 3000);
  });
  it('inclusion not known: no verdict', () => {
    assert.equal(X.globalCheck(15000, 3000, null, 12000, 3000).state, 'unknown');
  });
  it('pension 720 on an insured 12,000 at an agreed 6%: matched', () => {
    const p = X.penCheck(720, 12000, 0.06);
    assert.equal(p.state, 'matched');
    assert.equal(p.rate, 0.06);
  });
  it('pension 720 when 15,000 is insured at 6% (900): 180 less', () => {
    const p = X.penCheck(720, 15000, 0.06);
    assert.equal(p.state, 'difference');
    assert.equal(p.delta, -180);
  });
  it('no insured salary: cannot check', () => {
    assert.equal(X.penCheck(720, null, 0.06).state, 'missing');
  });
});
