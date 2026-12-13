// Banknote look (2027 redesign): a guilloche pattern generated from a seed, and the note card.
/* ===== banknote ===== */
// Each category is a note in its own colour, with its own fixed pattern seed and serial number.
const NOTE = {
  work: { n: 'var(--n-work)', seed: 2, sn: '01' },
  home: { n: 'var(--n-home)', seed: 4, sn: '02' },
  save: { n: 'var(--n-save)', seed: 6, sn: '03' },
  daily: { n: 'var(--n-daily)', seed: 3, sn: '04' },
  teen: { n: 'var(--n-teen)', seed: 7, sn: '05' },
  rights: { n: 'var(--n-rights)', seed: 5, sn: '06' },
};
const noteOf = (id) => NOTE[id] || NOTE.work;
const pad2 = (n) => String(n).padStart(2, '0');
// Wavy lines plus an optional rosette, drawn from the seed so the same note always looks the same.
// Pure markup: the stroke colour comes from CSS (currentColor), so it works in both themes.
const GUIL = new Map();
function guil(seed = 1, ring = true) {
  const key = seed + (ring ? 'r' : '');
  if (GUIL.has(key)) return GUIL.get(key);
  let waves = '';
  for (let k = 0; k < 14; k++) {
    const y0 = 8 + k * 14,
      amp = 5 + ((k + seed) % 4) * 3,
      f = 0.028 + (seed % 5) * 0.004,
      ph = k * 0.55 + seed;
    let d = '';
    for (let x = 0; x <= 360; x += 6) {
      const y = y0 + amp * Math.sin(x * f + ph) + 2 * Math.sin(x * f * 3.1 - ph);
      d += (x ? 'L' : 'M') + x + ' ' + y.toFixed(1);
    }
    waves += `<path d="${d}"/>`;
  }
  let ros = '';
  if (ring)
    for (let j = 0; j < 5; j++) {
      const R = 40 + j * 11,
        a = 6 + j * 1.5,
        n = 12 + j * 2;
      let d = '';
      for (let t = 0; t < 360; t += 4) {
        const th = (t * Math.PI) / 180,
          r = R + a * Math.sin(n * th + seed + j);
        d +=
          (t ? 'L' : 'M') + (100 + r * Math.cos(th)).toFixed(1) + ' ' + (100 + r * Math.sin(th)).toFixed(1);
      }
      ros += `<path d="${d}Z"/>`;
    }
  const svg = `<span class="guil" aria-hidden="true"><svg viewBox="0 0 360 200" preserveAspectRatio="none">${waves}</svg>${ros ? `<svg class="ros" viewBox="0 0 200 200">${ros}</svg>` : ''}</span>`;
  GUIL.set(key, svg);
  return svg;
}
// The note card. o: {cat, tag, attrs, cls, k1, k2, h, title, sub, val, unit, extra, ring}
// k1/k2 are the micro-text line (area, serial), val is the "face value" in Karantina.
function noteHTML(o) {
  const N = noteOf(o.cat),
    tag = o.tag || 'div',
    h = o.h || 'b';
  return `<${tag} class="note${o.cls ? ' ' + o.cls : ''}" style="--n:${N.n}" ${o.attrs || ''}>${guil(o.seed || N.seed, o.ring !== false)}
  ${o.k1 || o.k2 ? `<span class="nk"><span>${o.k1 || ''}</span><span dir="ltr">${o.k2 || ''}</span></span>` : ''}
  <span class="nb"><span class="nt"><${h} class="ntt">${o.title}</${h}>${o.sub ? `<span class="ns">${o.sub}</span>` : ''}</span>${o.val != null ? `<span class="nv"><b dir="ltr">${o.val}</b>${o.unit ? `<small>${o.unit}</small>` : ''}</span>` : ''}</span>${o.extra || ''}</${tag}>`;
}
