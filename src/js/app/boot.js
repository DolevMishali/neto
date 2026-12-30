// Global navigation clicks, first route, splash, test hook.
app.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]');
  if (g) return openLesson(g.dataset.go);
  const c = e.target.closest('[data-cat]');
  if (c) {
    location.hash = 'cat-' + c.dataset.cat;
    return;
  }
  const h = e.target.closest('[data-href]');
  if (h) {
    location.hash = h.dataset.href;
    if (!h.dataset.href) route();
  }
});

window.addEventListener('hashchange', route);
// the age grows with time: move it on by the whole years since it was entered
{
  const r = ageRoll(S.age, S.ageAt, day());
  if (r.age !== S.age || r.at !== S.ageAt) {
    S.age = r.age;
    S.ageAt = r.at;
    save();
  }
}
if (checkAch().length) save(); // record achievements already earned, without celebrating them
route();
if (sb && UID) syncNow();
/* ===== splash ===== */
(function () {
  const sp = $('splash');
  if (!sp) return;
  const t0 = performance.now();
  document.body.classList.add('splashing');
  sp.querySelector('.slogo').insertAdjacentHTML('beforeend', LOGO);
  // first open: start just before the N -> shekel morph so it plays while the splash is up
  logoMotion(sp, S.opens ? 0 : 2.1);
  const wm = sp.querySelector('.wm'),
    word = wm.dataset.wm;
  // letters are flex items, so a Latin wordmark in an RTL page would come out reversed
  wm.dir = /[\u0590-\u08ff]/.test(word) ? 'rtl' : 'ltr';
  wm.innerHTML = [...word]
    .map((c, i) => `<span style="animation-delay:${620 + i * 90}ms">${c}</span>`)
    .join('');
  const dots = sp.querySelector('.dots');
  let h = '';
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2,
      r = 110 + Math.random() * 80;
    h += `<b style="left:50%;top:46%;--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r}px;animation-delay:${700 + Math.random() * 250}ms"></b>`;
  }
  dots.innerHTML = h;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  S.opens = (S.opens || 0) + 1;
  save();
  const MIN = reduce ? 500 : S.opens > 1 ? 900 : 2300;
  let gone = false;
  function stagger() {
    [...app.children].forEach((e, i) => e.style.setProperty('--i', i));
    app
      .querySelectorAll('.hscroll,.catl,.tgrid')
      .forEach((g) => [...g.children].forEach((e, i) => e.style.setProperty('--i', i + 2)));
  }
  function finish() {
    if (gone) return;
    gone = true;
    stagger();
    sp.classList.add('out');
    document.body.classList.remove('splashing');
    document.body.classList.add('enter');
    setTimeout(() => {
      sp.remove();
    }, 700);
    setTimeout(() => document.body.classList.remove('enter'), 1800);
  }
  const go = () => setTimeout(finish, Math.max(0, MIN - (performance.now() - t0)));
  if (document.fonts && document.fonts.ready)
    Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]).then(go);
  else go();
  sp.addEventListener('click', () => {
    if (performance.now() - t0 > 700) finish();
  });
})();
window.NETO = {
  calc: { incomeTax, parseNum, fv, payment, legalAge, refundWindow, ilToday, slipRecon, grossUpFlat, level },
  lessons: () => ALL.map((l) => l.id),
  // payslip X-ray: draw rows from text lines as the PDF reader gives them ([[{x, s}]])
  slipX: (lines) => slipXrSet(lines),
  open: (id) => openLesson(id),
  // the short game: the round on screen, and what to press next for one right move
  play: () =>
    PG && {
      kind: PG.kind,
      w: PG.w,
      tier: PG.tier,
      over: !!PG.over,
      moves: PG.over ? [] : GAMES[PG.kind].moves(PG),
    },
  // the short game: every text that can stand on a tile, and fitting the letters on screen again
  playWords: () =>
    Object.values(PLAY).flatMap((w) =>
      w.p.flatMap(([a, b]) => [
        ['term', shortTerm(a)],
        ['mean', shortTerm(b)],
      ]),
    ),
  playFit: () => playFit($('play')),
  // class mode: codes, and a test account added for this page load only
  cls: {
    classCode,
    resultCode,
    readClassCode,
    line: teacherLine,
    addTeacher: (row) => CLS_EXTRA.push(row),
  },
  // nothing is about to change by itself: no screen transition, closing sheet or unsaved change
  // (an open sheet counts as busy only while it moves). Tests wait for this instead of a fixed time.
  idle: () => !TRANS && !STORE.t && !SHEETS && !SYNC.run && !SYNC.t,
  // accounts: ask now whether a newer version is up (account/update.js)
  update: () => updCheck(true),
  back: () => {
    if (!$('chat').hidden) {
      closeChat();
      return true;
    }
    if (!$('lesson').hidden) {
      closeLesson();
      return true;
    }
    if (location.hash && location.hash !== '#') {
      location.hash = '';
      return true;
    }
    return false;
  },
};
