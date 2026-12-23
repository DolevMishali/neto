// Page: learn (catalogue, search, category, topic).
/* ===== learn ===== */
let LQ = '',
  LF = 'all', // catalogue filter: all | rec | on
  LN = 20, // search results shown; "show more" adds 20
  AGEALL = 0; // 1: show lessons and topics for another age too (this visit only)
const fits = (l) => AGEALL || fitsAge(l, S.age);
const tFits = (t) => AGEALL || topicFits(t, S.age);
// the path from the user's profile: age, interests, status
const myPath = () => pathGrow(S.age, recTopics(), catsOrdered(), S.done);
// filter tabs for the catalogue (all, recommended for this user, started but not finished)
function lfTabs() {
  const tabs = [
    ['all', 'הכול'],
    ['rec', S.age ? `מומלץ לגיל ${S.age}` : 'מומלץ לך'],
    ['on', 'בתהליך'],
  ];
  return `<div class="ftabs" role="tablist" aria-label="סינון תחומים">${tabs
    .map(([k, t]) => `<button role="tab" aria-selected="${LF === k}" data-lf="${k}">${t}</button>`)
    .join('')}</div>`;
}
// the row that opens the path: where the user is on it, and the next lesson
function pathRow() {
  const p = myPath(),
    nx = pathNext(p, S.done, S.age),
    sd = p.filter((s) => s.d === s.ls.length).length;
  return `<a class="lrow pathr" href="#path"><span class="tile g">${SV('M5 19c3-6 11-2 14-9M5 19h.01M19 10h.01', 2.2)}</span><span class="lt"><b>המסלול שלי · שלב ${Math.min(sd + 1, p.length)} מתוך ${p.length}</b><small>${nx ? 'הבא: ' + nx.name : 'סיימת את כל המסלול'}</small></span>${CHEV}</a>`;
}
function learnPage() {
  const n = CATS.reduce(
    (a, c) => a + c.topics.reduce((b, t) => b + TOPICS[t].lessons.filter(fits).length, 0),
    0,
  );
  app.innerHTML = `<div class="ph"><div><h1>ללמוד</h1></div><small>${CATS.length} תחומים · ${n} שיעורים</small></div>
 <label class="searchbox"><span class="sr">חיפוש שיעור, מושג או כלי</span>${SV('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5', 2.2)}<input id="lq" type="search" autocomplete="off" value="${esc(LQ)}" placeholder="שיעור, מושג או כלי. למשל: טאבו"></label>
 <div id="lftabs">${LQ.trim() ? '' : pathRow() + lfTabs()}</div>
 <div id="lres"></div>`;
  learnRes();
}
// the line under a filtered list: how much is hidden because it is for another age, and a button to show it
function ageLine(h, one, many) {
  if (!h || AGEALL) return '';
  return `<p class="agel" role="status"><span>${h === 1 ? one : many.replace('{n}', h)}</span> <button class="linkbtn" data-ageall="1">להציג הכול</button></p>`;
}
function learnRes() {
  const el = $('lres');
  if (!el) return;
  const q = LQ.trim(),
    ft = $('lftabs');
  if (ft) ft.innerHTML = q ? '' : pathRow() + lfTabs();
  if (!q) {
    const mn = Object.keys(S.miss || {}).length,
      rec = recTopics(),
      cats = catsOrdered()
        .map((c) => {
          const vt = c.topics.filter(tFits),
            ls = vt.flatMap((t) => TOPICS[t].lessons.filter(fits));
          return { c, vt, ls, d: ls.filter((l) => S.done[l.id] != null).length };
        })
        .filter(
          ({ vt, ls, d }) =>
            vt.length &&
            (LF === 'all' || (LF === 'rec' ? vt.some((t) => rec.includes(t)) : d > 0 && d < ls.length)),
        );
    const empty =
      LF === 'on'
        ? 'עוד אין תחום בתהליך. כשמתחילים שיעור, התחום יופיע כאן.'
        : 'אין המלצות כרגע. אפשר לעדכן גיל ותחומי עניין בפרופיל.';
    el.innerHTML = `${cats.length ? '' : `<p class="lempty" role="status">${empty}</p>`}<div class="stack">${cats
      .map(({ c, ls, d }) => {
        return noteHTML({
          tag: 'button',
          cls: 'catn',
          attrs: `data-cat="${c.id}"`,
          cat: c.id,
          title: c.name,
          sub: c.sub,
          val: ls.length,
          unit: 'שיעורים',
          extra: `<span class="nf"><span>הושלמו</span><i aria-hidden="true"></i><span>${d} מתוך ${ls.length}</span></span>`,
        });
      })
      .join('')}</div>
  ${mn ? `<button class="rowlink" data-review="1" style="margin-top:12px"><span>חזרה על טעויות · ${mn} שאלות</span>${CHEV}</button>` : ''}`;
    return;
  }
  const W = findWords(q);
  let hid = 0;
  const R = [];
  findRank(findIndex(), q).forEach(({ it }) => {
    if (it.k === 'topic') {
      if (!tFits(it.t)) return hid++;
      const T = TOPICS[it.t];
      R.push({ k: 'נושא', t: T.name, s: T.desc + ' · ' + T.cat.name, c: T.cat.c, href: 'topic-' + it.t });
    } else if (it.k === 'lesson') {
      if (!fits(it.l)) return hid++;
      const T = TOPICS[it.l.topic],
        inName = W.every((v) => v.some((x) => it.f[0][0].includes(x) || it.f[1][0].includes(x)));
      R.push({
        k: 'שיעור',
        t: it.l.name,
        s: T.name + ' · ' + T.cat.name,
        c: T.cat.c,
        go: it.l.id,
        snip: inName ? '' : findSnip(it.txt, q),
      });
    } else if (it.k === 'term') {
      R.push({
        k: 'מושג',
        t: it.w,
        s: it.d,
        c: 'var(--rights)',
        href: it.tp ? 'topic-' + it.tp : 'tool-gloss',
      });
    } else {
      R.push({ k: 'כלי', t: it.x[1], s: it.x[2], c: 'var(--save)', href: 'tool-' + it.x[0] });
    }
  });
  const more =
    R.length > LN
      ? `<button class="rowlink" data-lmore="1"><span>להציג עוד תוצאות</span>${CHEV}</button>`
      : '';
  el.innerHTML = `<div class="sres"><p class="cnt" role="status">${R.length ? `נמצאו ${R.length} תוצאות` : "לא נמצא. אפשר לשאול את נטו בצ'אט."}</p>${ageLine(
    hid,
    'עוד תוצאה אחת מתאימה לגיל אחר.',
    'עוד {n} תוצאות מתאימות לגיל אחר.',
  )}${R.slice(0, LN)
    .map(
      (r) =>
        `<button class="sr1" style="--c:${r.c}" ${r.go ? `data-go="${r.go}"` : `data-href="${r.href}"`}><span class="k">${r.k}</span><span><b>${r.t}</b><span class="s">${r.s}</span>${r.snip ? `<span class="snip">${r.snip}</span>` : ''}</span></button>`,
    )
    .join('')}${more}</div>`;
}
// what search looks through, built on the first search (the text is already in the chosen language)
let FIDX = null;
function findIndex() {
  if (FIDX) return FIDX;
  FIDX = [];
  ORDER.forEach((t) => {
    const T = TOPICS[t],
      tn = fold(T.name);
    FIDX.push({
      k: 'topic',
      t,
      f: [
        [tn, 10],
        [fold(T.desc), 4],
        [fold(T.cat.name), 2],
      ],
    });
    T.lessons.forEach((l) => {
      const txt = lessonText(l);
      FIDX.push({
        k: 'lesson',
        l,
        txt,
        f: [
          [fold(l.name), 10],
          [tn, 3],
          [fold(txt), 1],
        ],
      });
    });
  });
  GL.forEach(([w, d, tp]) =>
    FIDX.push({
      k: 'term',
      w,
      d,
      tp,
      f: [
        [fold(w), 8],
        [fold(d), 2],
      ],
    }),
  );
  TOOLS().forEach((x) =>
    FIDX.push({
      k: 'tool',
      x,
      f: [
        [fold(x[1]), 8],
        [fold(x[2]), 2],
      ],
    }),
  );
  return FIDX;
}
app.addEventListener('click', (e) => {
  const f = e.target.closest('[data-lf]');
  if (f) {
    LF = f.dataset.lf;
    learnRes();
    const b = app.querySelector(`[data-lf="${LF}"]`);
    if (b) b.focus();
    return;
  }
  if (e.target.closest('[data-lmore]')) {
    LN += 20;
    learnRes();
    const r = app.querySelectorAll('.sres .sr1')[LN - 20];
    if (r) r.focus();
    return;
  }
  if (e.target.closest('[data-ageall]')) {
    AGEALL = 1;
    route();
  }
});
app.addEventListener('input', (e) => {
  if (e.target.id !== 'lq') return;
  LQ = e.target.value;
  LN = 20;
  learnRes();
});
