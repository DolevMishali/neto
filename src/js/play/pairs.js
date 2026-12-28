// Game 1, pairs: a pile of tiles. Touch a term, then its meaning; what lay under them opens.
// translations explain some terms in brackets; a tile has room only for the term itself
const shortTerm = (t) => t.replace(/\s*\([^)]*\)$/, '');
GAMES.pairs = {
  goal: 'כל מושג עם הפירוש שלו',
  how: 'נוגעים במושג צבעוני ואז בפירוש הלבן שלו. אריח כהה נפתח כשמורידים את מה שמעליו.',
  start(p) {
    const all = playPairs(p.w, playFits);
    let t = p.tier;
    while (PLAY_BOARDS[t].length / 2 > all.length) t--;
    p.board = PLAY_BOARDS[t];
    p.lines = playPick(all, p.board.length / 2, gameState(), day());
    p.at = playDeal(p.board);
    p.gone = {};
    p.sel = null;
  },
  // the tile's line, and whether it holds the term
  line: (p, i) => PLAY[p.w].p[p.lines[p.at[i][0]].i],
  isTerm: (p, i) => p.at[i][1] === 0,
  html(p) {
    const free = playFree(p.board, p.gone),
      rows = Math.max(...p.board.map((t) => t[1])) + 1;
    return `<div class="pile" style="--rows:${rows}">${p.board
      .map(([x, y, z], i) => {
        const term = this.isTerm(p, i),
          open = free.includes(i);
        return `<button class="pt ${term ? 'term' : 'mean'}${p.gone[i] ? ' gone' : open ? '' : ' cov'}" data-pt="${i}" style="--x:${x};--y:${y};--z:${z || 0};--i:${i}" ${open ? '' : 'aria-disabled="true"'} ${p.gone[i] ? 'tabindex="-1" aria-hidden="true"' : ''} aria-pressed="${p.sel === i}"><span data-fit="1">${shortTerm(this.line(p, i)[term ? 0 : 1])}</span></button>`;
      })
      .join('')}</div>`;
  },
  // a pair that can be taken now; with a tile in hand, the pair of that tile when it is open
  pair(p) {
    const free = playFree(p.board, p.gone),
      two = (n) => free.filter((i) => p.at[i][0] === n);
    const own = p.sel != null && two(p.at[p.sel][0]);
    return own && own.length === 2 ? own : p.lines.map((_, n) => two(n)).find((x) => x.length === 2);
  },
  moves(p) {
    const m = this.pair(p);
    // with a tile of another pair in hand, its kind goes first, so that pressing it swaps the tile
    const kind = p.sel != null && this.isTerm(p, p.sel);
    return (
      p.sel == null || m.includes(p.sel)
        ? m.filter((i) => i !== p.sel)
        : m.sort((a) => (this.isTerm(p, a) === kind ? -1 : 1))
    ).map((i) => `[data-pt="${i}"]`);
  },
  nudge(p) {
    return this.moves(p)[0];
  },
  hintKey(p) {
    return p.lines[p.at[this.pair(p)[0]][0]].k;
  },
  tap(p, i) {
    const el = (n) => playEl(`[data-pt="${n}"]`),
      select = (n) => {
        [p.sel, n].forEach((x) => x != null && el(x).setAttribute('aria-pressed', x === n));
        p.sel = n;
      };
    if (p.gone[i]) return;
    if (!playFree(p.board, p.gone).includes(i)) {
      playAnim(el(i), 'knock');
      buzz(6);
      return;
    }
    if (p.sel === i) {
      el(i).setAttribute('aria-pressed', 'false');
      p.sel = null;
      return;
    }
    if (p.sel == null || this.isTerm(p, p.sel) === this.isTerm(p, i)) {
      SND.pick();
      buzz(8);
      select(i);
      if (this.isTerm(p, i)) playSay(p, lineTxt(this.line(p, i)[0], 'מה הפירוש?'));
      return;
    }
    const a = p.sel;
    el(a).setAttribute('aria-pressed', 'false');
    p.sel = null;
    const term = this.isTerm(p, a) ? a : i,
      x = this.line(p, term);
    playSay(p, lineTxt(x[0], x[1]));
    if (p.at[a][0] !== p.at[i][0])
      return playMiss(p, [p.lines[p.at[a][0]].k, p.lines[p.at[i][0]].k], [el(a), el(i)]);
    this.take(p, a, i, el);
  },
  take(p, a, i, el) {
    const had = playFree(p.board, p.gone);
    p.gone[a] = p.gone[i] = true;
    const A = el(a).getBoundingClientRect(),
      B = el(i).getBoundingClientRect(),
      focused = document.activeElement === el(i) || document.activeElement === el(a);
    [
      [a, A, B],
      [i, B, A],
    ].forEach(([n, me, it]) => {
      const e = el(n);
      e.style.setProperty('--mx', (it.left - me.left) / 2 + 'px');
      e.style.setProperty('--my', (it.top - me.top) / 2 + 'px');
      e.classList.add('hit');
      e.setAttribute('aria-disabled', 'true');
      e.setAttribute('aria-hidden', 'true');
      e.tabIndex = -1;
    });
    playHit(p, p.lines[p.at[a][0]].k, el(i));
    const free = playFree(p.board, p.gone);
    playLater(p, 180, () =>
      free
        .filter((n) => !had.includes(n))
        .forEach((n) => {
          el(n).classList.remove('cov');
          el(n).classList.add('open');
          el(n).removeAttribute('aria-disabled');
        }),
    );
    playLater(p, 420, () => [a, i].forEach((n) => el(n).classList.add('gone')));
    if (!free.length) return playEnd(p);
    if (focused) el(free[0]).focus({ preventScroll: true });
  },
};
app.addEventListener('click', (e) => {
  const b = e.target.closest('#play [data-pt]');
  if (b && PG && !PG.over && PG.kind === 'pairs') GAMES.pairs.tap(PG, +b.dataset.pt);
});
