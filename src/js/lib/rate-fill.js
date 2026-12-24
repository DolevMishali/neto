// Lesson text can name a RATES figure as {{R:key}}, or a year as {{Y:n}} (this year in Israel minus n):
// fill each one in, in the chosen language. The chat's instructions (chat/prompt.js) and the tools use the same names.
//   {{M:key}} a yearly figure per month     {{E:key}} since when the figure applies    {{A:key}} the year it applies from
//   {{C:key}} the result of a worked example (lib/rate-examples.js)                    {{V}} month and year of the data, {{VY}} its year
/* ===== rate placeholders =====
   Runs once at load, after the language is set (strings are already translated) and after
   ui/format.js (rateTxt, nf, nf0). An unknown key becomes an empty string. */
function rateVal(k) {
  const r = RATES[k];
  if (!r) return '';
  if (typeof r.v === 'string') return r.v;
  if (Array.isArray(r.v) || r.f === '%') return rateTxt(k, r);
  if (r.f === 'n') return String(r.v);
  return Number.isInteger(r.v) ? nf0(r.v) : nf(r.v);
}
const rateYear = (k) => (RATES[k]?.eff.match(/20\d\d/) || [''])[0];
const THIS_YEAR = ilToday().getFullYear();
const fillRates = (s) =>
  typeof s === 'string'
    ? s
        .replace(/\{\{R:(\w+)\}\}/g, (m, k) => rateVal(k))
        .replace(/\{\{M:(\w+)\}\}/g, (m, k) => (RATES[k] ? nf0(parseNum(String(RATES[k].v)) / 12) : ''))
        .replace(/\{\{E:(\w+)\}\}/g, (m, k) => RATES[k]?.eff ?? '')
        .replace(/\{\{A:(\w+)\}\}/g, (m, k) => rateYear(k))
        .replace(/\{\{C:(\w+)\}\}/g, (m, k) => (RATE_EX[k] ? RATE_EX[k]() : ''))
        .replace(/\{\{V\}\}/g, asOf)
        .replace(/\{\{VY\}\}/g, RATES_V.slice(0, 4))
        .replace(/\{\{Y:(\d+)\}\}/g, (m, n) => String(THIS_YEAR - n))
    : s;
ALL.forEach((l) =>
  l.steps.forEach((st) => {
    for (const f of ['h', 'b', 'q', 'e']) if (st[f]) st[f] = fillRates(st[f]);
    if (st.o) st.o = st.o.map(fillRates);
    if (st.ex) st.ex = { h: fillRates(st.ex.h), b: fillRates(st.ex.b) };
  }),
);
