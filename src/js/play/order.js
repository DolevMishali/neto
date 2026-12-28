// Game 3, order: official amounts (RATES), from the smallest to the largest. Each right touch shows the amount.
const ORDER_N = [4, 5, 5, 6, 6], // amounts by difficulty
  ORDER_GAP = [2, 1.7, 1.5, 1.35, 1.25]; // each is at least this many times the one before it
// a short screen gets a shorter ladder, so that nothing to touch is below the edge
const orderFit = () => (innerHeight < 660 ? 4 : innerHeight < 760 ? 5 : 6);
const amountOf = (x) => parseNum(String(RATES[PLAY_NUM[x.i][1]].v));
const amountTxt = (v) => `${Number.isInteger(v) ? nf0(v) : nf(v)} ₪`;
GAMES.order = {
  goal: 'מהסכום הקטן לגדול',
  how: 'נוגעים בסכום הכי קטן, ואז בבא אחריו. כל נגיעה נכונה מגלה כמה זה.',
  start(p) {
    p.lines = playAmounts(
      playNums(playFits),
      Math.min(ORDER_N[p.tier], orderFit()),
      ORDER_GAP[p.tier],
      amountOf,
      gameState(),
      day(),
    );
    p.left = p.lines.map((_, i) => i);
    p.done = [];
  },
  // the place of the smallest amount left
  least: (p) => p.left.reduce((a, b) => (amountOf(p.lines[a]) < amountOf(p.lines[b]) ? a : b)),
  rung(p, n) {
    const top = Math.log(Math.max(...p.lines.map(amountOf))),
      v = p.done[n] == null ? null : amountOf(p.lines[p.done[n]]);
    return `<li class="${v == null ? '' : 'in'}" style="--w:${v == null ? 0 : Math.round((Math.log(v) / top) * 100)}%">${v == null ? '' : `<span>${PLAY_NUM[p.lines[p.done[n]].i][0]}</span><b class="num"><bdi dir="ltr">${amountTxt(v)}</bdi></b>`}</li>`;
  },
  html(p) {
    return `<ol class="rungs">${p.lines.map((_, n) => this.rung(p, n)).join('')}</ol><div class="amts">${p.lines
      .map(
        (x, i) =>
          `<button class="amt${p.left.includes(i) ? '' : ' gone'}" data-pa="${i}" ${p.left.includes(i) ? '' : 'tabindex="-1" aria-hidden="true"'}><span data-fit="1">${PLAY_NUM[x.i][0]}</span></button>`,
      )
      .join('')}</div>`;
  },
  moves(p) {
    return [`[data-pa="${this.least(p)}"]`];
  },
  nudge: () => '.amts',
  hintKey(p) {
    return p.lines[this.least(p)].k;
  },
  tap(p, i) {
    const b = playEl(`[data-pa="${i}"]`);
    if (!p.left.includes(i)) return;
    if (i !== this.least(p)) {
      playSay(p, lineTxt(PLAY_NUM[p.lines[i].i][0], 'יש כאן סכום קטן יותר.'));
      return playMiss(p, [p.lines[i].k], [b]);
    }
    const focused = document.activeElement === b;
    p.left = p.left.filter((x) => x !== i);
    p.done.push(i);
    const li = playEl(`.rungs li:nth-child(${p.done.length})`);
    li.outerHTML = this.rung(p, p.done.length - 1);
    b.classList.add('gone');
    b.tabIndex = -1;
    b.setAttribute('aria-hidden', 'true');
    playSay(p, lineTxt(PLAY_NUM[p.lines[i].i][0], amountTxt(amountOf(p.lines[i]))));
    playHit(p, p.lines[i].k, playEl(`.rungs li:nth-child(${p.done.length})`));
    if (!p.left.length) return playEnd(p);
    if (focused) playEl(`[data-pa="${p.left[0]}"]`).focus({ preventScroll: true });
  },
};
app.addEventListener('click', (e) => {
  const b = e.target.closest('#play [data-pa]');
  if (b && PG && !PG.over && PG.kind === 'order') GAMES.order.tap(PG, +b.dataset.pa);
});
