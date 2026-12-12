// Number count-up animation and flag icons.
/* ===== count-up ===== */
function countUp(root) {
  (root || app).querySelectorAll('[data-count]').forEach((el) => {
    const to = +el.dataset.count,
      suf = el.dataset.suf || '';
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !isFinite(to)) {
      el.textContent = nf0(to) + suf;
      return;
    }
    const t0 = performance.now(),
      D = 650;
    const f = (now) => {
      const k = Math.min(1, (now - t0) / D),
        e = 1 - Math.pow(1 - k, 3);
      el.textContent = nf0(to * e) + suf;
      if (k < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
}
const FLAG = {
  ok: 'M5 12l5 5 9-10',
  warn: 'M12 8v5M12 17h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  bad: 'M18 6 6 18M6 6l12 12',
};
const flag = (k, h) => `<div class="flag ${k}">${SV(FLAG[k], 2.2)}<div>${h}</div></div>`;
