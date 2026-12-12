// Review lesson built from questions answered wrong.
/* ===== engine 2: invest calculator, glossary, review, goal, chat ===== */
IC.calc =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19l5-6 4 3 7-9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 7h5v5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
IC.book =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 17a3 3 0 0 1 3-3h11" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
IC.redo =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M4 4v5h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
IC.send =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12 4 4l3 8-3 8z" fill="currentColor" transform="scale(-1 1) translate(-24 0)"/></svg>';

/* --- review mistakes --- */
S.miss = S.miss || {};
function stepByKey(k) {
  const i = k.lastIndexOf(':'),
    lid = k.slice(0, i),
    idx = +k.slice(i + 1);
  const l = ALL.find((x) => x.id === lid);
  const s = l && l.steps[idx];
  return s && s.t === 'q' ? { ...s, _k: k } : null;
}
// questions due today come first (oldest due date first), then the rest; at most 8 per session
function reviewLesson() {
  const D = S.mdue || {},
    steps = Object.keys(S.miss)
      .sort((a, b) => (D[a] || '').localeCompare(D[b] || ''))
      .map(stepByKey)
      .filter(Boolean)
      .slice(0, 8);
  if (!steps.length) return null;
  return {
    id: 'review-0',
    topic: 'review',
    i: 0,
    name: 'חזרה על טעויות',
    min: Math.max(1, Math.round(steps.length / 2)),
    steps: [
      {
        t: 'c',
        tag: 'חזרה',
        h: 'חוזרים על מה שהיה קשה',
        b: `<p>${steps.length} שאלות שטעית בהן בעבר. תשובה נכונה דוחה את השאלה לחזרה בעוד 3 ימים, ואחרי עוד תשובה נכונה היא יוצאת מהרשימה.</p>`,
      },
      ...steps,
    ],
  };
}
app.addEventListener('click', (e) => {
  if (!e.target.closest('[data-review]')) return;
  const l = reviewLesson();
  if (!l) return;
  TOPICS.review = { name: 'חזרה על טעויות', cat: { c: 'var(--rights)', name: '' }, lessons: [l] };
  openLesson(l.id, l);
});
