// Lesson text can name a RATES figure as {{R:key}}: fill each one in, in the chosen language.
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
const fillRates = (s) => (typeof s === 'string' ? s.replace(/\{\{R:(\w+)\}\}/g, (m, k) => rateVal(k)) : s);
ALL.forEach((l) =>
  l.steps.forEach((st) => {
    for (const f of ['h', 'b', 'q', 'e']) if (st[f]) st[f] = fillRates(st[f]);
    if (st.o) st.o = st.o.map(fillRates);
    if (st.ex) st.ex = { h: fillRates(st.ex.h), b: fillRates(st.ex.b) };
  }),
);
