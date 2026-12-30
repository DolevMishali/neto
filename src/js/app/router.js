// Hash router and screen entrance.
function route() {
  const h = location.hash.slice(1);
  // a page that fails to draw shows the error screen (app/errors.js), never a blank or half-drawn one
  const go = () => {
    try {
      draw(h);
    } catch (e) {
      crashPage(e);
    }
  };
  if (
    document.startViewTransition &&
    ROUTED &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    lesson.hidden
  ) {
    try {
      // a quick second tap skips the running transition; its promises then reject, which is expected
      const vt = document.startViewTransition(go);
      vt.ready.catch(() => {});
      TRANS = vt;
      const end = () => {
        if (TRANS === vt) TRANS = null;
      };
      vt.finished.then(end, end);
      return;
    } catch (e) {}
  }
  ROUTED = 1;
  go();
}
function draw(h) {
  header();
  if (ACCT) {
    if (accGate(h)) return; // sign-in and the first-time notice come before every screen
    accFeatures();
    if (!featOn(h === 'cls-admin' ? 'class' : h)) h = ''; // switched off for this user: the home page
  }
  // the account tool for Neto staff opens by its address in both modes; nothing links to it
  if (featOn('class') && (clsOn() || h === 'cls-admin')) return classRoute(h);
  document.body.classList.remove('clsm', 'clsboard');
  if (S.ageSet == null && h !== 'settings' && h !== 'a11y' && h !== 'privacy' && h !== 'terms') {
    OB.step = OB.step || 0;
    obPage();
    setTab(h);
    window.scrollTo(0, 0);
    return;
  }
  document.body.classList.remove('onb');
  document.body.classList.toggle('reelm', h === 'reels');
  if (h !== 'reels' && RIO) {
    RIO.disconnect();
    RIO = null;
    cancelAnimationFrame(RBAR);
  } // leaving reels: stop observing and drawing
  const P = {
    reels: reelsPage,
    game: gamesPage,
    'game-pairs': () => gamePage('pairs'),
    'game-sort': () => gamePage('sort'),
    'game-order': () => gamePage('order'),
    learn: learnPage,
    path: pathPage,
    tools: toolsPage,
    profile: profilePage,
    settings: profilePage,
    a11y: a11yPage,
    privacy: privacyPage,
    terms: termsPage,
    'tool-retire': retirePage,
    'tool-slip': slipPage,
    'tool-invest': investPage,
    'tool-compound': compoundPage,
    'tool-tax': taxPage,
    'tool-gloss': glossPage,
    'tool-jobq': jobqPage,
    'tool-refund': refundPage,
    'tool-rguide': rguidePage,
    'tool-money': moneyPage,
    'tool-scam': scamPage,
    'tool-mortgage': mortgagePage,
    'tool-budget': budgetPage,
    'tool-rights': rightsPage,
  };
  if (P[h]) P[h]();
  else if (h.startsWith('cat-')) cat(h.slice(4));
  else if (h.startsWith('topic-')) topic(h.slice(6));
  else home();
  setTab(h);
  window.scrollTo(0, 0);
  countUp(app);
  enter();
}
let TRANS = null, // the screen transition that is running
  ROUTED = 0,
  ENT = 0,
  PAINTED = 0;
// staggered entrance for the new screen (skipped on first paint, where the splash runs its own)
function enter() {
  if (!PAINTED) {
    PAINTED = 1;
    return;
  }
  if (REDUCE() || document.body.classList.contains('splashing')) return;
  [...app.children].forEach((e, i) => e.style.setProperty('--i', Math.min(i, 8)));
  app
    .querySelectorAll('.catl,.topics,.tgrid,.achs,.sres')
    .forEach((g) => [...g.children].forEach((e, i) => e.style.setProperty('--i', Math.min(i + 1, 10))));
  app.classList.remove('stg');
  void app.offsetWidth;
  app.classList.add('stg');
  clearTimeout(ENT);
  ENT = setTimeout(() => app.classList.remove('stg'), 900);
}
