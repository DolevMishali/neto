// The rules of the short game on the home page: which round comes next, the board, what was learned. No DOM.
// Unit-tested in tests/unit/play.test.mjs.
/* ===== play: rules =====
   A round is 40-60 seconds of one of three games: pairs (a pile of tiles), sort (cards to two sides) and
   order (amounts from small to large). The player chooses, and one of the three is suggested. Rounds get harder as a
   visit goes on, and a visit suggests another game than the last one did; a new part of the day (morning, noon,
   evening) opens one too. There are no lives, no clock and no waiting: a mistake only means that no coin was earned yet.
   Each line is a coin in its area's jar: earned once it was right first time, with a star when that happens again on
   another day. S.gm holds it all (GameState in types/app.d.ts). */
const PLAY_KINDS = ['pairs', 'sort', 'order'];
const PLAY_GAP = 30 * 60e3; // this long without playing, and the next round opens a new visit
// Boards for the pairs game: [column, row, layer] of each tile, in tile sizes. A tile is covered by every tile of a
// higher layer that lies over any part of it.
const PLAY_BOARDS = [
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [0.5, 1],
    [1.5, 1],
    [0, 2],
    [1, 2],
    [2, 2],
  ],
  [...playGrid(3), [0.5, 0.5, 1]],
  [...playGrid(4), [0.5, 0.5, 1], [1.5, 1.5, 1]],
  [...playGrid(4), [0, 0.5, 1], [2, 0.5, 1], [1, 1.5, 1], [0.5, 2.5, 1]],
  [...playGrid(4), [0, 0.5, 1], [2, 0.5, 1], [1, 1.5, 1], [0.5, 2.5, 1], [0.5, 1, 2], [1.5, 2, 2]],
];
function playGrid(rows) {
  const out = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < 3; x++) out.push([x, y, 0]);
  return out;
}
const playCovers = (a, b) =>
  (a[2] || 0) > (b[2] || 0) && Math.abs(a[0] - b[0]) < 1 && Math.abs(a[1] - b[1]) < 1;
// the tiles that can be tapped; gone: tile number -> true once it was taken off
const playFree = (board, gone) =>
  board
    .map((t, i) => i)
    .filter((i) => !gone[i] && !board.some((u, j) => !gone[j] && j !== i && playCovers(u, board[i])));
function playShuffle(a, rnd = Math.random) {
  const o = [...a];
  for (let i = o.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
}
// Put pairs on a board by taking it apart: two free tiles at a time get the two halves of a pair, so the board can
// always be finished. Taking a pair off never covers another tile, so no order of play gets stuck.
// Returns [pair number, 0 term | 1 meaning] for each tile.
function playDeal(board, rnd = Math.random) {
  for (;;) {
    const at = [],
      gone = {};
    let n = 0;
    while (n < board.length / 2) {
      const free = playShuffle(playFree(board, gone), rnd);
      if (free.length < 2) break;
      const flip = rnd() < 0.5 ? 1 : 0;
      at[free[0]] = [n, flip];
      at[free[1]] = [n, 1 - flip];
      gone[free[0]] = gone[free[1]] = true;
      n++;
    }
    if (n === board.length / 2) return at;
  }
}

/* --- what to play --- */
// the lines of an area that fit the age: [{k: key, i: place, topic}]
const playPairs = (w, fits) =>
  PLAY[w].p.map((x, i) => ({ k: `${w}:p${i}`, i, topic: x[2] })).filter((x) => fits(x.topic));
const playCards = (w, fits) =>
  PLAY[w].s[2].map((x, i) => ({ k: `${w}:s${i}`, i, topic: x[3] })).filter((x) => fits(x.topic));
const playNums = (fits) =>
  PLAY_NUM.map((x, i) => ({ k: `num:n${i}`, i, topic: x[2] })).filter((x) => fits(x.topic));
// every line that has a coin in the jar
const playLines = (w, fits) =>
  w === 'num' ? playNums(fits) : [...playPairs(w, fits), ...playCards(w, fits)];
// the areas with enough lines for a game; the teen area is for up to 18, and comes first for them
const playWorlds = (kind, fits, age) => {
  const young = age && age <= 18,
    ids = Object.keys(PLAY).filter((w) => w !== 'teen'),
    of = kind === 'sort' ? playCards : playPairs;
  return [...(young ? ['teen'] : []), ...ids].filter((w) => of(w, fits).length >= 4);
};
/** @returns {GameState} */
const playNew = () => ({ r: 0, v: 0, run: 0, w: 0, at: 0, k: {}, kd: {}, miss: {} });
// whether this game was ever played to its end: each of its lines is then either right or missed
const playSeen = (gm, kind) =>
  [...Object.keys(gm.k), ...Object.keys(gm.miss)].some((k) =>
    kind === 'order' ? k.startsWith('num:') : k.split(':')[1][0] === kind[0],
  );
// Which round is next. worlds: gives the areas for a kind of game; part: whether this part of the day was played.
// want: the game the player chose; without it, the one to suggest. In the answer, visit says whether the round opens a
// new visit.
function playNext(gm, worlds, now, part, want) {
  const visit = !gm.v || !part || now - gm.at > PLAY_GAP || now < gm.at,
    v = visit ? gm.v + 1 : gm.v,
    run = visit ? 0 : gm.run,
    lead = (v - 1) % 3,
    kind = want || PLAY_KINDS[(lead + [0, 0, 1, 2][run % 4]) % 3],
    all = kind === 'order' ? ['num'] : worlds(kind),
    w = all[gm.w % all.length],
    // the first round of all is the easiest; later visits start one step up; a game never played before stays easier
    tier = Math.min(playSeen(gm, kind) ? 4 : 2, run + (v > 1 ? 1 : 0));
  return { kind, tier, visit, v, run, w };
}
// n lines for a round: first those missed before, then new ones, then those that can get a star today, then the rest
function playPick(lines, n, gm, today, rnd = Math.random) {
  const rank = (x) => (gm.miss[x.k] ? 0 : !gm.k[x.k] ? 1 : gm.k[x.k] < 2 && gm.kd[x.k] < today ? 2 : 3);
  return playShuffle(lines, rnd)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, n);
}
// n amounts that are clearly apart: each at least `gap` times the one before it
function playAmounts(lines, n, gap, val, gm, today, rnd = Math.random) {
  const out = [];
  for (const x of playPick(lines, lines.length, gm, today, rnd)) {
    const v = val(x);
    if (out.length < n && out.every((y) => Math.max(v, val(y)) / Math.min(v, val(y)) >= gap)) out.push(x);
  }
  return out;
}
// Record a line after a round. Returns 1 when it earned a coin, 2 when the coin got its star, 0 when nothing changed.
function playMark(gm, k, clean, today) {
  if (!clean) {
    gm.miss[k] = 1;
    return 0;
  }
  delete gm.miss[k];
  if (!gm.k[k]) {
    gm.k[k] = 1;
    gm.kd[k] = today;
    return 1;
  }
  if (gm.k[k] === 1 && gm.kd[k] < today) {
    gm.k[k] = 2;
    gm.kd[k] = today;
    return 2;
  }
  return 0;
}
// what playMark would return for a line that was right, without recording it
const playWould = (gm, k, today) => (!gm.k[k] ? 1 : gm.k[k] === 1 && gm.kd[k] < today ? 2 : 0);
// the part of the day: 0 morning, 1 noon, 2 evening (the small hours belong to the evening)
const playPart = (hour) => (hour >= 5 && hour < 12 ? 0 : hour >= 12 && hour < 17 ? 1 : 2);
// Mark this part of the day as played. True for the first round of the part.
function playPartMark(gm, today, part) {
  if (gm.pd !== today) {
    gm.pd = today;
    gm.pm = 0;
  }
  if (gm.pm & (1 << part)) return false;
  gm.pm |= 1 << part;
  return true;
}
// the coins of an area: [0 none | 1 coin | 2 with a star, for each line]
const playCoins = (gm, w, fits) => playLines(w, fits).map((x) => gm.k[x.k] || 0);
// How the coins lie in the jar: those with a star at the bottom, then the others, then the empty places. A place never
// goes back as more is learned, so a new coin only ever falls on top.
const playSlots = (coins) => coins.slice().sort((a, b) => b - a);
