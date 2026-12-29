// The short game, on a screen of its own (#game) that a button on the home page opens: the round in hand, its frame, and what all three games share.
/* ===== play: screen =====
   PG is the round being played. A move changes PG at once and the picture follows, so leaving the page in the middle
   of an animation loses nothing: coming back draws the same round from PG. GAMES[kind] is one game:
     start(p)      deals the round: p.lines (what it plays with) and the game's own fields
     html(p)       its picture as it stands now
     nudge(p)      a selector of something to touch
     moves(p)      selectors to press, in order, for one right move (hints and tests)
   The games are in pairs.js, sort.js and order.js; the end of a round is in finish.js. */
/** @type {any} */
let PG = null;
/** @type {Record<string, any>} */
const GAMES = {};
const gameState = () => S.gm || PLAY0;
const PLAY0 = playNew(); // stands in until the first round ends
const playFits = (t) => topicFits(t, S.age || 0);
const playAreas = (kind) => playWorlds(kind, playFits, S.age);
const partNow = () => playPart(new Date().getHours());
const partPlayed = (i) => gameState().pd === day() && !!((gameState().pm || 0) & (1 << i));
const playUp = () => playNext(gameState(), playAreas, Date.now(), partPlayed(partNow()));
function playStart() {
  PG = {
    ...playUp(),
    age: S.age,
    state: S.gm,
    row: 0,
    best: 0,
    right: 0,
    bad: {},
    moved: false,
    over: null,
    msg: '',
  };
  GAMES[PG.kind].start(PG);
  if (gameState().r < 3) PG.msg = GAMES[PG.kind].how;
}
// the round to show: the one in hand, or a new one when there is none, the profile changed or it is an old one
function playNow() {
  const stale =
    !PG ||
    PG.state !== S.gm ||
    (PG.age !== S.age && (!PG.moved || PG.over)) ||
    (PG.over && (Date.now() - PG.over.at > PLAY_GAP || !partPlayed(partNow())));
  if (stale) playStart();
  return PG;
}
const SPEAKER = 'M4 9v6h4l5 4V5L8 9z';
function playDraw(focus) {
  const el = $('play');
  if (!el) return;
  const p = playNow();
  el.style.setProperty('--n', worldColor(p.w));
  el.dataset.kind = p.over ? 'over' : p.kind;
  if (p.over) el.innerHTML = playOverHTML(p);
  else
    el.innerHTML = `<div class="plh">${flowerSVG(playPetalsNow(p), 48, '')}<div class="plt"><small>${worldName(p.w)}</small><h1 id="plH" tabindex="-1">${GAMES[p.kind].goal}</h1></div>
  <button class="plbtn" data-plhint="1" aria-label="רמז">${SV('M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.7 1 1.5 1 2.5h6c0-1 .2-1.8 1-2.5A6 6 0 0 0 12 3z')}</button>
  <button class="plbtn" data-plmute="1" aria-pressed="${!gameState().q}" aria-label="צלילים">${SV(gameState().q ? SPEAKER + 'M17 9l5 6M22 9l-5 6' : SPEAKER + 'M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11')}</button></div>
  <div class="plb">${GAMES[p.kind].html(p)}</div>
  <div class="plf"><p class="plm" role="status">${p.msg}</p><span class="plrow" ${p.row > 2 ? '' : 'hidden'}>${rowTxt(p.row)}</span></div>`;
  playFit(el);
  // the app's font may arrive after the first drawing
  if (document.fonts) document.fonts.ready.then(() => PG === p && playFit(el));
  if (p.over) playOverShow(el, p);
  else playNudge();
  if (focus) {
    window.scrollTo(0, 0);
    $('plH').focus({ preventScroll: true });
  }
}
const rowTxt = (n) => `רצף ${n}`;
// this round's flower with the petals opened so far
function playPetalsNow(p) {
  return playLines(p.w, playFits).map((x) => {
    const g = gameState();
    return p.lit && p.lit[x.k] ? playWould(g, x.k, day()) || g.k[x.k] || 0 : g.k[x.k] || 0;
  });
}
// long words, mostly in Russian and Amharic: smaller letters until the text fits its tile
function playFit(root) {
  root.querySelectorAll('[data-fit]').forEach((e) => {
    let s = 100;
    while (s > 62 && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)) {
      s -= 6;
      e.style.fontSize = s + '%';
    }
  });
}
/* --- what a move does --- */
const playEl = (q) => {
  const el = $('play');
  return el && el.querySelector(q);
};
// run a later part of an animation, if the same round is still on screen
function playLater(p, ms, fn) {
  setTimeout(() => PG === p && $('play') && fn(), REDUCE() ? 0 : ms);
}
function playSay(p, html) {
  p.msg = html;
  const m = playEl('.plm');
  if (m) m.innerHTML = html;
}
const lineTxt = (a, b) => `<b>${a}</b> ${b}`;
// a line that was right; at: the element the sparks fly from
function playHit(p, k, at) {
  p.moved = true;
  SND.hit(p.row);
  p.row++;
  p.best = Math.max(p.best, p.row);
  p.right++;
  buzz(p.row > 4 ? [12, 30, 18] : 12);
  if (!p.bad[k]) {
    p.lit = p.lit || {};
    p.lit[k] = 1;
    const i = playLines(p.w, playFits).findIndex((x) => x.k === k),
      e = playEl(`.plh [data-pp="${i}"]`);
    if (e) e.setAttribute('class', `pp p${playPetalsNow(p)[i]} new`);
  }
  if (at) playSparks(at, Math.min(6 + p.row * 2, 18));
  playRow(p);
  playNudge();
}
function playMiss(p, ks, els) {
  p.moved = true;
  ks.forEach((k) => (p.bad[k] = 1));
  p.row = 0;
  SND.miss();
  buzz([30, 40, 30]);
  els.forEach((e) => playAnim(e, 'no'));
  playRow(p);
  playNudge();
}
function playRow(p) {
  const r = playEl('.plrow');
  if (!r) return;
  r.hidden = p.row < 3;
  r.textContent = rowTxt(p.row);
  if (p.row > 2) playAnim(r, 'up');
}
// play a CSS animation again from its start
function playAnim(e, cls) {
  if (!e) return;
  e.classList.remove(cls);
  void e.offsetWidth;
  e.classList.add(cls);
}
function playSparks(at, n) {
  const el = $('play');
  if (!el || REDUCE()) return;
  const a = at.getBoundingClientRect(),
    b = el.getBoundingClientRect(),
    d = document.createElement('div');
  d.className = 'sparks';
  d.setAttribute('aria-hidden', 'true');
  d.style.left = a.left + a.width / 2 - b.left + 'px';
  d.style.top = a.top + a.height / 2 - b.top + 'px';
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 + Math.random(),
      r = 40 + Math.random() * 55;
    d.insertAdjacentHTML(
      'beforeend',
      `<i style="--dx:${Math.round(Math.cos(t) * r)}px;--dy:${Math.round(Math.sin(t) * r)}px"></i>`,
    );
  }
  el.appendChild(d);
  setTimeout(() => d.remove(), 700);
}
// nobody moved for a while: something to touch glows softly, three times, without giving the answer away
let NUDGE = 0;
function playNudge() {
  clearTimeout(NUDGE);
  const p = PG;
  if (p && !p.over)
    NUDGE = setTimeout(() => PG === p && !p.over && playAnim(playEl(GAMES[p.kind].nudge(p)), 'glow'), 9000);
}
function playHint(p) {
  GAMES[p.kind].moves(p).forEach((q) => playAnim(playEl(q), 'glow'));
}

app.addEventListener('click', (e) => {
  const b = e.target.closest('#play [data-plhint],#play [data-plmute],#play [data-plmore]');
  if (!b) return;
  if (b.dataset.plhint) {
    // a hint costs nothing but the petal: the line is marked as not known yet
    PG.bad[GAMES[PG.kind].hintKey(PG)] = 1;
    playHint(PG);
    playNudge();
  } else if (b.dataset.plmute) {
    S.gm = { ...gameState(), q: !gameState().q };
    PG.state = S.gm;
    save();
    SND.pick();
    playDraw();
    focusBack(b);
  } else if (b.dataset.plmore) {
    PG = null;
    playDraw(true);
  }
});
// the game's own screen (#game)
function gamePage() {
  app.innerHTML = `<div class="topbar">${backBtn('', 'בית')}<span class="tbend"><span class="tstat"><span><b class="xpn">${S.xp}</b> נק׳</span></span>${langGlobe()}</span></div>
 <section id="play" class="play" aria-labelledby="plH"></section>`;
  playDraw();
}
// the button on the home page that opens it: which game waits there, and that area's flower as it stands
function gameButton() {
  const p = PG && PG.moved && !PG.over && PG.state === S.gm ? PG : playUp(),
    petals = playPetals(gameState(), p.w, playFits),
    open = petals.filter(Boolean).length;
  return `<a class="gobtn" href="#game" style="--n:${worldColor(p.w)}">${flowerSVG(petals, 48, '')}<span class="gt"><b>משחק</b><small>${KIND_NAME[p.kind]} · ${worldName(p.w)}</small></span><span class="gn"><span class="sr">עלים פתוחים: </span><bdi class="num" dir="ltr">${open}/${petals.length}</bdi></span>${CHEV}</a>`;
}
