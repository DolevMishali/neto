// Game 2, sort: a deck of cards and two sides. Throw the card to its side, or press the side.
const SORT_N = [6, 7, 8, 8, 8]; // cards by difficulty
GAMES.sort = {
  goal: 'לאיזה צד זה שייך?',
  how: 'זורקים את הכרטיס לצד הנכון, או נוגעים בצד. טעות? הכרטיס פשוט חוזר לסוף הערימה.',
  start(p) {
    const all = playCards(p.w, playFits),
      side = (x) => PLAY[p.w].s[2][x.i][1],
      picked = playPick(all, SORT_N[p.tier], gameState(), day());
    // at least two cards for each side, so the round never answers itself
    [0, 1].forEach((s) => {
      while (picked.filter((x) => side(x) === s).length < 2) {
        const add = all.find((x) => side(x) === s && !picked.includes(x)),
          out = picked.findIndex((x) => side(x) !== s);
        if (!add || out < 0) break;
        picked[out] = add;
      }
    });
    p.lines = picked;
    p.deck = playShuffle(picked.map((_, i) => i));
    p.sum = [0, 0];
  },
  card: (p) => PLAY[p.w].s[2][p.lines[p.deck[0]].i],
  deckHTML(p) {
    if (!p.deck.length) return '';
    return `${p.deck
      .slice(1, 3)
      .map((_, i) => `<span class="scb" style="--b:${i + 1}" aria-hidden="true"></span>`)
      .join('')}<div class="sc" id="plCard"><b data-fit="1">${this.card(p)[0]}</b></div>`;
  },
  html(p) {
    const [a, b] = PLAY[p.w].s,
      left = 'M15 6l-6 6 6 6',
      right = 'M9 6l6 6-6 6',
      rtl = document.dir === 'rtl';
    return `<div class="deck">${this.deckHTML(p)}</div><div class="bins">${[a, b]
      .map(
        (t, s) =>
          `<button class="bin b${s}" data-ps="${s}">${SV((s === 0) === rtl ? right : left, 2.6)}<b>${t}</b><span class="num" aria-hidden="true">${p.sum[s]}</span></button>`,
      )
      .join('')}</div>`;
  },
  moves(p) {
    return [`[data-ps="${this.card(p)[1]}"]`];
  },
  nudge: () => '#plCard',
  hintKey: (p) => p.lines[p.deck[0]].k,
  // which way a side lies on the screen: 1 right, -1 left
  dir: (s) => ((s === 0) === (document.dir === 'rtl') ? 1 : -1),
  put(p, s) {
    const c = this.card(p),
      n = p.deck.shift(),
      k = p.lines[n].k,
      bin = playEl(`[data-ps="${s}"]`),
      old = $('plCard'),
      ok = c[1] === s;
    playSay(p, lineTxt(c[0] + ':', c[2]));
    old.removeAttribute('id');
    if (ok) {
      p.sum[s]++;
      bin.querySelector('.num').textContent = p.sum[s];
      playAnim(bin, 'got');
      old.style.setProperty('--to', this.dir(s));
      old.classList.add('off');
      playHit(p, k, bin);
    } else {
      p.deck.push(n);
      playMiss(p, [k], [bin]);
      old.classList.add('sunk');
    }
    // the next card is on the table at once, under the one that leaves
    const deck = playEl('.deck');
    deck.querySelectorAll('.scb').forEach((e) => e.remove());
    old.setAttribute('aria-hidden', 'true');
    deck.insertAdjacentHTML('afterbegin', this.deckHTML(p));
    playFit(deck);
    setTimeout(() => old.remove(), REDUCE() ? 0 : 340);
    if (!p.deck.length) playEnd(p);
  },
};
app.addEventListener('click', (e) => {
  const b = e.target.closest('#play [data-ps]');
  if (b && PG && !PG.over && PG.kind === 'sort') GAMES.sort.put(PG, +b.dataset.ps);
});
/* the card follows the finger; past a third of the way, or on a flick, it goes to that side */
let SDRAG = null;
app.addEventListener('pointerdown', (e) => {
  const c = e.target.closest('#plCard');
  if (!c || !PG || PG.over) return;
  SDRAG = { c, x: e.clientX, t: e.timeStamp, dx: 0 };
  c.classList.add('held');
  try {
    c.setPointerCapture(e.pointerId);
  } catch (_) {}
});
app.addEventListener('pointermove', (e) => {
  if (!SDRAG) return;
  SDRAG.dx = e.clientX - SDRAG.x;
  SDRAG.c.style.transform = `translateX(${SDRAG.dx}px) rotate(${(SDRAG.dx / 18).toFixed(1)}deg)`;
  [0, 1].forEach((s) => {
    const b = playEl(`[data-ps="${s}"]`);
    if (b) b.classList.toggle('near', SDRAG.dx * GAMES.sort.dir(s) > 40);
  });
});
function sortDrop(e) {
  if (!SDRAG) return;
  const { c, dx, t } = SDRAG,
    fast = Math.abs(dx) > 30 && Math.abs(dx) / Math.max(1, e.timeStamp - t) > 0.5;
  SDRAG = null;
  c.classList.remove('held');
  document.querySelectorAll('#play .bin.near').forEach((b) => b.classList.remove('near'));
  if (!c.isConnected || c.id !== 'plCard') return;
  if (e.type === 'pointerup' && (fast || Math.abs(dx) > 80))
    GAMES.sort.put(PG, dx * GAMES.sort.dir(0) > 0 ? 0 : 1);
  else spring(dx, 0, (v) => (c.style.transform = Math.abs(v) < 0.5 ? '' : `translateX(${v}px)`));
}
app.addEventListener('pointerup', sortDrop);
app.addEventListener('pointercancel', sortDrop);
