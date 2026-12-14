// "New" and "coming soon" tags: on what was added lately, and on what shows but is not connected yet.
/* ===== fresh tags =====
   NEW_AT: features and lessons added in December 2026, tagged until NEW_UNTIL.
   SOON_AT: [selector, text] for parts that do not work yet. Remove an entry when it ships.
   Tags are added to the rendered page, so no existing text or translation key changes. */
const NEW_UNTIL = '2027-01-31';
// round-3 lessons (13.12.2026)
const NEW_LESSONS = ['budget-1', 'bank-1', 'tax-2', 'tax-3', 'pension-3', 'payslip-3'];
const NEW_AT = [
  'a[href="#tool-money"] .ntt',
  'a[href="#tool-money"] .lt > b',
  'a[href="#tool-scam"] > b',
  'a.feat[href="#tool-scam"] b',
  'a[href="#tool-rguide"] > b',
  '#setLang',
  'h2.bkh',
  ...NEW_LESSONS.map((id) => `[data-go="${id}"] .nt2 > b`),
];
const SOON_AT = [['label.drop[for="slipFile"]', 'זיהוי אוטומטי של המספרים מתמונה']];
function freshTag(soon) {
  return `<span class="ntag${soon ? ' soon' : ''}">${soon ? 'בקרוב' : 'חדש'}</span>`;
}
function markFresh() {
  if (day() <= NEW_UNTIL) {
    for (const el of app.querySelectorAll(NEW_AT.join(','))) {
      if (!el.querySelector('.ntag')) el.insertAdjacentHTML('beforeend', ' ' + freshTag(false));
    }
  }
  for (const [sel, t] of SOON_AT) {
    for (const el of app.querySelectorAll(sel)) {
      const line = `<span class="soonl">${t} ${freshTag(true)}</span>`;
      if (!el.querySelector('.ntag')) el.insertAdjacentHTML('beforeend', line);
    }
  }
}
// pages redraw themselves and parts of themselves, so tag whatever is added
new MutationObserver(markFresh).observe(app, { childList: true, subtree: true });
