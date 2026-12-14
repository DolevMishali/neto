// Banknote look (2027 redesign): the note card, a flat colour per area.
/* ===== banknote ===== */
// Each category is a note in its own colour, with its own serial number.
const NOTE = {
  work: { n: 'var(--n-work)', sn: '01' },
  home: { n: 'var(--n-home)', sn: '02' },
  save: { n: 'var(--n-save)', sn: '03' },
  daily: { n: 'var(--n-daily)', sn: '04' },
  teen: { n: 'var(--n-teen)', sn: '05' },
  rights: { n: 'var(--n-rights)', sn: '06' },
};
const noteOf = (id) => NOTE[id] || NOTE.work;
const pad2 = (n) => String(n).padStart(2, '0');
// The note card. o: {cat, tag, attrs, cls, k1, k2, h, title, sub, val, unit, extra}
// k1/k2 are the micro-text line (area, serial), val is the "face value" (a big number).
function noteHTML(o) {
  const N = noteOf(o.cat),
    tag = o.tag || 'div',
    h = o.h || 'b';
  return `<${tag} class="note${o.cls ? ' ' + o.cls : ''}" style="--n:${N.n}" ${o.attrs || ''}>
  ${o.k1 || o.k2 ? `<span class="nk"><span>${o.k1 || ''}</span><span dir="auto">${o.k2 || ''}</span></span>` : ''}
  <span class="nb"><span class="nt"><${h} class="ntt">${o.title}</${h}>${o.sub ? `<span class="ns">${o.sub}</span>` : ''}</span>${o.val != null ? `<span class="nv"><b dir="ltr">${o.val}</b>${o.unit ? `<small>${o.unit}</small>` : ''}</span>` : ''}</span>${o.extra || ''}</${tag}>`;
}
