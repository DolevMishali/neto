// The garden: a flower for each area, with a petal for each of its lines (lib/play.js).
// petals: [0 closed | 1 open | 2 gold]. Up to 10 petals stand in one ring, the rest in an inner one.
function flowerSVG(petals, size, label) {
  const outer = petals.length > 14 ? Math.ceil(petals.length * 0.56) : petals.length,
    inner = petals.length - outer;
  const one = (v, i) => {
    const out = i < outer,
      n = out ? outer : inner,
      turn = ((out ? i : i - outer) + (out ? 0 : 0.5)) / n,
      w = Math.min(out ? 11 : 9, (out ? 100 : 66) / n);
    return `<g transform="rotate(${(turn * 4 * 90).toFixed(1)})"><ellipse class="pp p${v}" data-pp="${i}" cx="0" cy="${out ? -34 : -19}" rx="${w.toFixed(1)}" ry="${out ? 14 : 9}"/></g>`;
  };
  const open = petals.filter(Boolean).length;
  return `<svg class="flower" viewBox="-50 -50 100 100" width="${size}" height="${size}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${petals.map(one).join('')}<circle class="pc${open === petals.length ? ' full' : ''}" r="${inner ? 8 : 11}"/></svg>`;
}
const worldName = (w) => (w === 'num' ? 'מספרים' : CATS.find((c) => c.id === w).name);
const worldColor = (w) => (w === 'num' ? 'var(--n-num)' : noteOf(w).n);
// all the flowers side by side
function gardenHTML(worlds, now) {
  return `<ul class="garden" aria-label="הגינה שלי">${[...worlds, 'num']
    .map((w) => {
      const p = playPetals(gameState(), w, playFits),
        open = p.filter(Boolean).length;
      return `<li class="${w === now ? 'now' : ''}" style="--n:${worldColor(w)}">${flowerSVG(p, 44)}<b>${worldName(w)}</b><small dir="ltr">${open}/${p.length}</small></li>`;
    })
    .join('')}</ul>`;
}
