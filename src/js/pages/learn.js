// Page: learn (catalogue, search, category, topic).
/* ===== learn ===== */
let LQ = '';
function learnPage() {
  const n = CATS.reduce((a, c) => a + c.topics.reduce((b, t) => b + TOPICS[t].lessons.length, 0), 0);
  app.innerHTML = `<div class="ph"><div><h1>ללמוד</h1></div><small>${CATS.length} תחומים · ${n} שיעורים</small></div>
 <label class="searchbox"><span class="sr">חיפוש שיעור, מושג או כלי</span>${SV('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5', 2.2)}<input id="lq" type="search" autocomplete="off" value="${esc(LQ)}" placeholder="שיעור, מושג או כלי. למשל: טאבו"></label>
 <div id="lres"></div>`;
  learnRes();
}
function learnRes() {
  const el = $('lres');
  if (!el) return;
  const q = LQ.trim();
  if (!q) {
    const mn = Object.keys(S.miss || {}).length;
    el.innerHTML = `<div class="stack">${catsOrdered()
      .map((c) => {
        const ls = c.topics.flatMap((t) => TOPICS[t].lessons),
          d = ls.filter((l) => S.done[l.id] != null).length;
        return noteHTML({
          tag: 'button',
          cls: 'catn',
          attrs: `data-cat="${c.id}"`,
          cat: c.id,
          ring: false,
          title: c.name,
          sub: c.sub,
          val: ls.length,
          unit: 'שיעורים',
          extra: `<span class="nf"><span dir="ltr">NT ${noteOf(c.id).sn}</span><i aria-hidden="true"></i><span>${d} מתוך ${ls.length}</span></span>`,
        });
      })
      .join('')}</div>
  ${mn ? `<button class="rowlink" data-review="1" style="margin-top:12px"><span>חזרה על טעויות · ${mn} שאלות</span>${CHEV}</button>` : ''}`;
    return;
  }
  const ql = q.toLowerCase(),
    R = [];
  ORDER.forEach((t) => {
    const T = TOPICS[t];
    if ((T.name + ' ' + T.desc).toLowerCase().includes(ql))
      R.push({ k: 'נושא', t: T.name, s: T.desc + ' · ' + T.cat.name, c: T.cat.c, href: 'topic-' + t });
    T.lessons.forEach((l) => {
      if (l.name.toLowerCase().includes(ql))
        R.push({ k: 'שיעור', t: l.name, s: T.name + ' · ' + T.cat.name, c: T.cat.c, go: l.id });
    });
  });
  GL.forEach(([w, d, tp]) => {
    if ((w + ' ' + d).toLowerCase().includes(ql))
      R.push({ k: 'מושג', t: w, s: d, c: 'var(--rights)', href: tp ? 'topic-' + tp : 'tool-gloss' });
  });
  TOOLS().forEach((x) => {
    if ((x[1] + ' ' + x[2]).toLowerCase().includes(ql))
      R.push({ k: 'כלי', t: x[1], s: x[2], c: 'var(--save)', href: 'tool-' + x[0] });
  });
  el.innerHTML = `<div class="sres"><p class="cnt" role="status">${R.length ? `נמצאו ${R.length} תוצאות` : "לא נמצא. אפשר לשאול את נטו בצ'אט."}</p>${R.slice(
    0,
    30,
  )
    .map(
      (r) =>
        `<button class="sr1" style="--c:${r.c}" ${r.go ? `data-go="${r.go}"` : `data-href="${r.href}"`}><span class="k">${r.k}</span><span><b>${r.t}</b><span class="s">${r.s}</span></span></button>`,
    )
    .join('')}</div>`;
}
app.addEventListener('input', (e) => {
  if (e.target.id !== 'lq') return;
  LQ = e.target.value;
  learnRes();
});
