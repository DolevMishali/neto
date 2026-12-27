// Formatting and escaping, shared tool icons, back button.
/* ===== tools ===== */
const nf = (n) => n.toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const IC = {
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M3.5 6l1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="var(--ok)"/><path d="m7.5 12.5 3 3 6-7" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#d9761a"/><path d="M12 7v6M12 16.5v.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="var(--home)"/><path d="M12 11v6M12 7.5v.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>',
};
const backBtn = (href, label) => `<button class="back" data-href="${href}">${BK} ${label}</button>`;
const nf0 = (n) => Math.round(n).toLocaleString('he-IL');
// the month and year the official figures are right for ("December 2026"), from RATES_V
const MONTHS = [
  'ינואר #',
  'פברואר #',
  'מרץ #',
  'אפריל #',
  'מאי #',
  'יוני #',
  'יולי #',
  'אוגוסט #',
  'ספטמבר #',
  'אוקטובר #',
  'נובמבר #',
  'דצמבר #',
];
const asOf = () => MONTHS[+RATES_V.slice(5) - 1].replace('#', RATES_V.slice(0, 4));
// a RATES entry as display text: % for rates, ₪ for amounts, plain for counts
const rateTxt = (k, r) =>
  typeof r.v === 'string'
    ? r.v + (r.f === '₪' ? ' ₪' : '')
    : k === 'tax'
      ? r.v.map((x) => Math.round(x[1] * 100) + '%').join(' · ')
      : Array.isArray(r.v)
        ? r.v.map((x) => +(x * 100).toFixed(2) + '%').join(' · ')
        : r.f === 'n'
          ? String(r.v)
          : r.f === '%'
            ? (r.v < 1 ? +(r.v * 100).toFixed(1) : r.v) + '%'
            : (Number.isInteger(r.v) ? nf0(r.v) : nf(r.v)) + ' ₪';
// "as of / source" line under a tool result: each source of the RATES entries used, with their dates, plus the full list
const srcLine = (...ks) => {
  const by = new Map();
  for (const r of ks.map((k) => RATES[k]).filter(Boolean)) {
    const e = by.get(r.src) || by.set(r.src, { url: r.url, eff: [] }).get(r.src);
    if (r.eff !== 'קבוע' && !e.eff.includes(r.eff)) e.eff.push(r.eff);
  }
  const parts = [...by].map(
    ([src, e]) =>
      `<a href="${e.url}" target="_blank" rel="noopener">${src}</a>${e.eff.length ? ` (${e.eff.join(', ')})` : ''}`,
  );
  return fillRates(
    `<p class="note-s srcln">נכון ל{{V}} · מקורות: ${parts.join(' · ')} · <a href="#privacy">כל המספרים ומקורותיהם</a></p>`,
  );
};
// parse a typed or extracted number ("12,500 ₪" -> 12500, "4,4" -> 4.4); see parseNum in lib/calc.js
const numRaw = parseNum;
// user input in the calculators: amounts, rates and counts are never negative
const num = (x) => {
  const n = numRaw(x);
  return n == null ? null : Math.max(0, n);
};
