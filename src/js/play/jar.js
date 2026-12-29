// The jars: one for each area, with a coin for each of its lines that was right (lib/play.js).
// Coins lie in rows of three from the bottom up, and the jar is full to its lid exactly when every line has its coin.
// slots: [0 empty | 1 coin | 2 coin with a star], as playSlots gives them.
const JAR = { x: 9, w: 62, top: 22, h: 72 };
function jarSVG(slots, size, label) {
  const n = slots.length,
    cols = n > 8 ? 3 : 2,
    rows = Math.ceil(n / cols),
    dy = Math.min(JAR.h / (rows + 0.35), 18),
    cw = JAR.w / cols;
  const rx = Math.min(cw / 2 - 1, 13),
    ry = Math.min((dy - 1.6) * 0.42, 6),
    edge = dy - 1.6 - ry * 2; // what is seen of the coin's side
  const coin = (v, i) => {
    const row = Math.floor(i / cols),
      last = row === rows - 1 ? n - row * cols : cols, // a short top row stands in the middle
      x = 40 + ((i % cols) - (last - 1) / 2) * cw,
      y = JAR.top + JAR.h - row * dy - edge - ry;
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="jc c${v}" data-jc="${i}" style="--d:${Math.round(y - 14)}px"><path class="je" d="M${-rx} 0v${edge.toFixed(1)}a${rx} ${ry.toFixed(1)} 0 0 0 ${2 * rx} 0V0z"/><ellipse class="jf" rx="${rx}" ry="${ry.toFixed(1)}"/>${size > 100 ? `<path class="js" transform="scale(1 ${((ry / rx) * 1.25).toFixed(2)})" d="M0-6l1.5 4.5L6 0 1.5 1.5 0 6l-1.5-4.5L-6 0l4.5-1.5z"/>` : ''}</g></g>`;
  };
  return `<svg class="jar" viewBox="0 0 80 100" width="${size * 0.8}" height="${size}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><rect class="jb" x="4" y="14" width="72" height="84" rx="13"/>${slots.map(coin).join('')}<rect class="jl" x="13" y="2" width="54" height="10" rx="4"/></svg>`;
}
const worldName = (w) => (w === 'num' ? 'מספרים' : CATS.find((c) => c.id === w).name);
const worldColor = (w) => (w === 'num' ? 'var(--n-num)' : noteOf(w).n);
// put a coin in a jar on screen: it falls from the lid, or gets its star where it lies
function jarPut(svg, i, v) {
  const e = svg && svg.querySelector(`[data-jc="${i}"]`);
  if (!e) return;
  const lies = !e.classList.contains('c0');
  e.setAttribute('class', `jc c${v} ${lies ? 'star' : 'fall'}`);
  if (!lies) playAnim(svg.querySelector('.jl'), 'lift');
}
// all the jars side by side
function jarsHTML(worlds, now) {
  return `<ul class="jars" aria-label="הצנצנות שלי">${[...worlds, 'num']
    .map((w) => {
      const c = playSlots(playCoins(gameState(), w, playFits)),
        got = c.filter(Boolean).length;
      return `<li class="${w === now ? 'now' : ''}" style="--n:${worldColor(w)}">${jarSVG(c, 56)}<b>${worldName(w)}</b><small dir="ltr">${got}/${c.length}</small></li>`;
    })
    .join('')}</ul>`;
}
