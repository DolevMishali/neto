// The end of a round: the coins that were earned, what to look at again, and the next round.
const PLAY_XP = 3; // points for a round; double for the first one in each part of the day
const PARTS = ['בבוקר', 'בצהריים', 'בערב'];
const KIND_NAME = { pairs: 'זוגות', sort: 'מיון', order: 'סולם הסכומים' };
function playEnd(p) {
  const g = { ...gameState() },
    up = playUp(p.kind), // counted now: another game may have been finished since this round was dealt
    today = day(),
    part = partNow();
  if (g.k === PLAY0.k) Object.assign(g, { k: {}, kd: {}, miss: {} });
  const before = playSlots(playCoins(g, p.w, playFits)),
    got = p.lines.map((x) => playMark(g, x.k, !p.bad[x.k], today));
  g.r++;
  g.v = up.v;
  g.run = up.run + 1;
  g.at = Date.now();
  if (p.kind !== 'order') g.w++;
  g.best = Math.max(g.best || 0, p.best);
  const fresh = playPartMark(g, today, part),
    gain = PLAY_XP * (fresh ? 2 : 1);
  S.xp += gain;
  playSet(g);
  p.state = g;
  // the other games' rounds that nobody has touched yet are dealt again, by what was just learned
  Object.keys(HAND).forEach((k) => k !== p.kind && !HAND[k].moved && delete HAND[k]);
  p.over = {
    at: g.at,
    before,
    after: playSlots(playCoins(g, p.w, playFits)),
    coins: got.filter((x) => x === 1).length,
    stars: got.filter((x) => x === 2).length,
    gain,
    fresh,
    part,
    shown: false,
  };
  checkAch();
  save(true);
  clearTimeout(NUDGE);
  setTimeout(
    () => {
      if (PG === p) playDraw(true);
    },
    REDUCE() ? 0 : 620,
  );
}
// what a line says, for the list of lines to look at again: [name, text, topic]
function playLineOf(p, x) {
  if (p.kind === 'pairs') return PLAY[p.w].p[x.i];
  if (p.kind === 'sort') return [PLAY[p.w].s[2][x.i][0], PLAY[p.w].s[2][x.i][2], x.topic];
  return [PLAY_NUM[x.i][0], amountTxt(amountOf(x)), x.topic];
}
const nextTxt = 'לשיעור הבא';
const coinsTxt = (n) => (n === 1 ? 'מטבע אחד נכנס לצנצנת' : `מטבעות שנכנסו לצנצנת: ${n}`);
const starsTxt = (n) => (n === 1 ? 'מטבע אחד קיבל כוכב' : `מטבעות שקיבלו כוכב: ${n}`);
function playOverHTML(p) {
  const o = p.over,
    next = playUp(p.kind),
    lesson = recNext(),
    miss = p.lines.filter((x) => p.bad[x.k]).slice(0, 2),
    all = o.after.length,
    have = o.after.filter(Boolean).length,
    full = have === all && o.before.some((x) => !x);
  const news = [o.coins ? coinsTxt(o.coins) : '', o.stars ? starsTxt(o.stars) : '']
    .filter(Boolean)
    .join(', ');
  const title = full
    ? 'הצנצנת מלאה'
    : !miss.length
      ? 'בלי אף טעות'
      : { pairs: 'הלוח נקי', sort: 'הכול במקום', order: 'הסולם מלא' }[p.kind];
  return `<div class="over done2">${o.shown || (miss.length && !full) ? '' : confetti()}
  <div class="ovf">${jarSVG(o.shown ? o.after : o.before, 150, `מטבעות בצנצנת: ${have} מתוך ${all}`)}</div>
  <small>${worldName(p.w)}</small><h1 id="plH" tabindex="-1">${title}</h1>
  <p class="ovn">${news || 'המטבעות האלה כבר בצנצנת. ביום אחר הם יקבלו כוכב.'}</p>
  <div class="ovs"><span>רצף הכי ארוך <b class="num">${p.best}</b></span><span>נקודות <b class="num" dir="ltr">+${o.gain}</b></span></div>
  ${
    miss.length
      ? `<ul class="ovm">${miss
          .map((x) => playLineOf(p, x))
          .map(([a, b, t]) => `<li><span><b>${a}</b> ${b}</span><a href="#topic-${t}">לשיעורים</a></li>`)
          .join('')}</ul>`
      : ''
  }
  <button class="big-btn plmore" data-plmore="1"><b>עוד סיבוב</b><small>${KIND_NAME[next.kind]} · ${worldName(next.w)}</small></button>
  <div class="ovb"><a class="big-btn ghost" href="#game">משחק אחר</a>${lesson ? `<button class="big-btn ghost" data-go="${lesson.id}">${nextTxt}</button>` : ''}</div>
  <div class="ovd"><span>הסיבובים של היום</span>${PARTS.map((t, i) => `<span class="${partPlayed(i) ? 'on' : ''}">${partPlayed(i) ? SV('M5 12l5 5 9-10', 3) : '<i aria-hidden="true"></i>'}${t}<span class="sr">${partPlayed(i) ? 'היה סיבוב' : 'עוד לא היה סיבוב'}</span></span>`).join('')}</div>
  ${jarsHTML(playAreas('pairs'), p.w)}</div>`;
}
// the new coins fall in one after the other
function playOverShow(el, p) {
  const o = p.over;
  const xp = app.querySelector('.topbar .xpn');
  if (xp) xp.textContent = String(S.xp);
  if (o.shown) return;
  o.shown = true;
  SND.win();
  buzz([20, 40, 20, 40, 60]);
  let n = 0;
  o.after.forEach((v, i) => {
    if (v === o.before[i]) return;
    const m = n++;
    playLater(p, 350 + m * 220, () => {
      jarPut(playEl('.ovf .jar'), i, v);
      SND.coin(m);
    });
  });
}
