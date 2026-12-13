// Pure money-model helpers for payslip checks and lessons (no DOM, no rates).
// Amounts are in shekels; sums are done in integer agorot (agorot() in lib/calc.js).
// null always means "unknown" and is never turned into 0; 0 is a known zero.
/* ===== ledger ===== */
const ledgerSum = (xs) => xs.reduce((a, x) => a + agorot(x), 0) / 100;

// An agreed total that may or may not include a global (fixed) overtime amount.
// includes: true = the total already contains it, false = it is paid on top, null = not known yet.
function splitPay(total, global, includes) {
  if (total == null || global == null || includes == null) return null;
  return includes
    ? { base: ledgerSum([total, -global]), cash: total }
    : { base: total, cash: ledgerSum([total, global]) };
}

// Payslip lines -> what reaches the bank and what is taxed.
// kind: cash (paid in money) · benefit (taxable value, no money) · deduction (from pay, e.g. tax, pension)
// · netShare (the worker's share of a benefit, taken from net pay). amount null = unknown.
// bank / taxBase are null when a line they depend on is unknown.
function slipBuild(lines) {
  const BANK = { cash: 1, benefit: 0, deduction: -1, netShare: -1 },
    TAX = { cash: 1, benefit: 1, deduction: 0, netShare: 0 };
  const total = (w) => {
    const ls = lines.filter((l) => w[l.kind]);
    if (ls.some((l) => l.amount == null)) return null;
    return ledgerSum(ls.map((l) => w[l.kind] * l.amount));
  };
  return { bank: total(BANK), taxBase: total(TAX), unknown: lines.filter((l) => l.amount == null).length };
}

// A deposit as a share of its base: only when the base is known and positive.
const rateOf = (amount, base) => (amount == null || !(base > 0) ? null : amount / base);

// Leave or sick balance: opening + accrued + signed adjustments - used, in one unit.
// Returns null (blocked) when the parts are in different units (days vs hours).
function leaveClose(b) {
  const units = new Set([b.unit, ...(b.units || [])].filter(Boolean));
  if (units.size > 1) return null;
  return ledgerSum([b.open, b.accrued, ...(b.adj || []), -b.used]);
}

// Day-by-day balance: the lowest point and the closing balance. moves: [{ day, amount }].
function flowLow(open, moves) {
  let bal = agorot(open),
    low = bal,
    lowDay = 0;
  for (const m of [...moves].sort((a, b) => a.day - b.day)) {
    bal += agorot(m.amount);
    if (bal < low) {
      low = bal;
      lowDay = m.day;
    }
  }
  return { low: low / 100, lowDay, close: bal / 100 };
}

// A card charge in the bank vs the purchases (and refunds) behind it, counted once:
// spent = the purchases, out = the money that left the bank, left = what still needs explaining.
function cardMatch(purchases, charge) {
  const spent = ledgerSum(purchases);
  return { spent, out: charge, left: ledgerSum([charge, -spent]) };
}

// Overdraft interest for a balance held a number of days, simple interest on a day basis (e.g. 365).
const overdraftCost = (balance, annualRate, days, basis = 365) =>
  Math.round(((Math.abs(balance) * annualRate * days) / basis) * 100) / 100;

// Extra payslip lines the user adds (lines not entered in the main fields) and their effect on
// the money that reaches the bank. kind: pay | benefit | ded | info | unclear. inGross (pay and
// benefit only): whether the amount is already inside the gross entered: true / false / null.
// Returns the signed effect, or null when it cannot be known yet.
function extraEffect(x) {
  if (x.amount == null) return null;
  if (x.kind === 'pay') return x.inGross == null ? null : x.inGross ? 0 : x.amount;
  if (x.kind === 'benefit') return x.inGross == null ? null : x.inGross ? -x.amount : 0;
  if (x.kind === 'ded') return -x.amount;
  if (x.kind === 'info') return 0;
  return null; // unclear: stays visible and blocks the rebuilt total
}
// Rebuilt net from the main fields (rebuilt) plus the extra lines; null while any line is unknown.
function slipRebuild(rebuilt, extras) {
  const eff = extras.map(extraEffect),
    blockers = extras.filter((_, i) => eff[i] == null);
  return { net: blockers.length ? null : ledgerSum([rebuilt, ...eff]), eff, blockers };
}

// Agreed pay with global overtime vs the payslip's base and overtime lines.
// state: unknown (inclusion not known) · missing (no payslip base) · matched · difference.
// delta = payslip cash (base + overtime) - agreed cash.
function globalCheck(agreed, global, includes, slipBase, slipOt) {
  if (agreed == null || global == null) return { state: 'missing', need: 'agreed' };
  if (includes == null) return { state: 'unknown' };
  if (slipBase == null) return { state: 'missing', need: 'base', exp: splitPay(agreed, global, includes) };
  const exp = splitPay(agreed, global, includes),
    delta = ledgerSum([slipBase, slipOt || 0, -exp.cash]);
  return { state: delta ? 'difference' : 'matched', exp, delta };
}

// Employee pension deduction vs the insured salary and the agreed employee rate (a fraction).
// state: missing (no insured salary) · rate (no agreed rate: only the actual rate) · matched · difference.
function penCheck(pen, insured, agreedRate) {
  const rate = rateOf(pen, insured);
  if (rate == null) return { state: 'missing' };
  if (agreedRate == null) return { state: 'rate', rate };
  const exp = Math.round(insured * agreedRate * 100) / 100,
    delta = ledgerSum([pen, -exp]);
  return { state: delta ? 'difference' : 'matched', rate, exp, delta };
}
