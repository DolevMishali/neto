// Page: the recommended path (#path): topics in order for the user's age, interests and status.
/* ===== path ===== */
function pathPage() {
  const p = myPath(),
    nx = pathNext(p, S.done, S.age),
    cur = nx && p.find((s) => s.t === nx.topic),
    sd = p.filter((s) => s.d === s.ls.length).length,
    tl = p.reduce((a, s) => a + s.ls.length, 0),
    dl = p.reduce((a, s) => a + s.d, 0);
  app.innerHTML = `${backBtn('learn', 'ללמוד')}
  ${noteHTML({
    cat: cur ? TOPICS[cur.t].cat.id : 'save',
    h: 'h1',
    title: 'המסלול שלי',
    sub: S.age ? `לגיל ${S.age}, לפי מה שבחרת בפרופיל` : 'לפי מה שבחרת בפרופיל',
    val: `${sd}/${p.length}`,
    unit: 'שלבים',
    k1: 'מסלול מומלץ',
    k2: `${dl} מתוך ${tl} שיעורים`,
  })}
  <p class="pathi">${p.length} נושאים לפי הסדר. מתחילים מלמעלה, וכל שלב נפתח בשיעור הבא שמתאים לגיל.</p>
  <h2 class="lbl">השלבים</h2>
  <div class="path">${p
    .map((s, i) => {
      const T = TOPICS[s.t],
        done = s.d === s.ls.length,
        now = s === cur;
      return `<button class="node${now ? ' cur' : ''}${done ? ' dn' : ''}" style="--c:${T.cat.c}" ${now ? `data-pgo="${nx.id}"` : `data-href="topic-${s.t}"`}>
      <span class="c" aria-hidden="true">${done ? '✓' : i + 1}</span><span class="nt2"><b>${T.name}</b><span>${T.cat.name} · ${s.d} מתוך ${s.ls.length} שיעורים${now ? ' · הבא: ' + nx.name : ''}</span><span class="why">${whyTopic(s.t)}</span></span>${now ? `<span class="startp" aria-hidden="true">${s.d ? 'להמשיך' : 'להתחיל'}</span>` : ''}</button>`;
    })
    .join('')}</div>
  ${nx ? '' : `<p class="lempty" role="status">סיימת את כל השלבים במסלול. כל הכבוד!</p>`}
  <a class="rowlink" href="#profile"><span>לעדכן גיל ותחומי עניין</span>${CHEV}</a>
  <p class="disc">המסלול נבנה במכשיר לפי הגיל, המצב ותחומי העניין. שיעורים לגיל אחר לא נכנסים אליו, ואפשר למצוא אותם בחיפוש.</p>`;
}
// the current stage opens its next lesson (not data-go, so the "new" tag of a lesson does not land on the topic name)
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-pgo]');
  if (b) openLesson(b.dataset.pgo);
});
