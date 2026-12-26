// Guided tax-refund tracker: per open tax year, what to collect and what to watch out for. Pure, no DOM.
// Documents and steps only: no form field numbers and no amounts (those need the official form layout).
/* ===== refund guide rules ===== */
// reasons that can be ticked for a year; two jobs is derived from the number of employers
const RG_REASONS = [
  ['part', 'עבדתי רק חלק מהשנה'],
  ['degree', 'סיימתי תואר או לימודי מקצוע'],
  ['kids', 'יש לי ילדים מתחת לגיל 18'],
  ['reserve', 'מילואים כלוחם/ת 30 ימים ומעלה בשנה שלפני'],
  ['donate', 'תרמתי לעמותה מוכרת'],
  ['pension', 'הפקדתי לפנסיה באופן עצמאי'],
];
// documents, in the order they are listed; `on` says when a document is needed
/** @type {any[][]} */
const RG_DOCS = [
  ['106', 'טופס 106 מכל מעסיק שעבדת אצלו בשנה הזאת', () => true],
  ['degree', 'אישור על סיום התואר או לימודי המקצוע', (r) => r.includes('degree')],
  ['reserve', 'אישור על ימי המילואים בשנה שלפני', (r) => r.includes('reserve')],
  ['donate', 'קבלות על התרומות', (r) => r.includes('donate')],
  ['pension', 'אישור שנתי על ההפקדות העצמאיות לפנסיה', (r) => r.includes('pension')],
  ['bank', 'פרטי חשבון הבנק שאליו יועבר ההחזר', () => true],
];
const RG_STATUS = ['לא התחלתי', 'אספתי מסמכים', 'הגשתי', 'ההחזר התקבל'];
// employers: null = not answered, 0 = did not work, 1, 2, 3 = three or more
function rgYear(raw) {
  const y = raw && typeof raw === 'object' ? raw : {};
  const e = [0, 1, 2, 3].includes(y.e) ? y.e : null,
    r = Array.isArray(y.r) ? y.r.filter((k) => RG_REASONS.some((x) => x[0] === k)) : [],
    g = y.g && typeof y.g === 'object' && !Array.isArray(y.g) ? y.g : {},
    s = [0, 1, 2, 3].includes(y.s) ? y.s : 0;
  return { e, c: y.c === true, f: y.f === true, r, g, s };
}
// what to show for one year: documents (with collected marks), warnings, and how many reasons point to a refund
function rgPlan(raw) {
  const y = rgYear(raw),
    noWork = y.e === 0,
    docs = noWork ? [] : RG_DOCS.filter((d) => d[2](y.r)).map(([k, t]) => ({ k, t, got: !!y.g[k] })),
    reasons = y.r.length;
  return {
    ...y,
    noWork,
    docs,
    got: docs.filter((d) => d.got).length,
    // two or more employers without tax coordination can end in a debt rather than a refund
    debt: y.e >= 2 && !y.c,
    need106: !noWork && y.e != null && !y.f,
    reasons,
  };
}
