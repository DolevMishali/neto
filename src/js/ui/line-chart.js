// Responsive SVG line chart with tooltip.
/* ===== line chart: SVG at the element's real width, animated between values, tooltip by pointer, touch or keys =====
   o = {series:[{name,color,vals,dash,area}], xl:i=>axis label, tt:i=>tooltip title, fmt:v=>text}; time runs with the reading direction */
function lineChart(fig, o) {
  const tgt = {
    mx: Math.max(1, ...o.series.flatMap((s) => s.vals)) * 1.06,
    vals: o.series.map((s) => s.vals),
  };
  if (!fig._init) {
    fig._init = 1;
    fig.tabIndex = 0;
    fig.innerHTML = '<svg aria-hidden="true"></svg><div class="ftip" aria-live="polite"></div>';
    const at = (x) => {
      const r = fig.getBoundingClientRect(),
        p = fig._p,
        n = fig._o.series[0].vals.length - 1,
        rtl = document.documentElement.dir === 'rtl';
      let f = (x - r.left - p.l) / (r.width - p.l - p.r);
      if (rtl) f = 1 - f;
      return Math.max(0, Math.min(n, Math.round(f * n)));
    };
    fig.addEventListener('pointermove', (e) => {
      fig._i = at(e.clientX);
      lcRender(fig);
    });
    fig.addEventListener('pointerdown', (e) => {
      fig._i = at(e.clientX);
      lcRender(fig);
    });
    fig.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') {
        fig._i = null;
        lcRender(fig);
      }
    });
    fig.addEventListener('focus', () => {
      if (fig._i == null) {
        fig._i = fig._o.series[0].vals.length - 1;
        lcRender(fig);
      }
    });
    fig.addEventListener('blur', () => {
      fig._i = null;
      lcRender(fig);
    });
    fig.addEventListener('keydown', (e) => {
      const n = fig._o.series[0].vals.length - 1,
        rtl = document.documentElement.dir === 'rtl';
      let i = fig._i == null ? n : fig._i;
      if (e.key === 'ArrowRight') i += rtl ? -1 : 1;
      else if (e.key === 'ArrowLeft') i += rtl ? 1 : -1;
      else if (e.key === 'Home') i = 0;
      else if (e.key === 'End') i = n;
      else return;
      e.preventDefault();
      fig._i = Math.max(0, Math.min(n, i));
      lcRender(fig);
    });
    try {
      fig._ro = new ResizeObserver(() => lcRender(fig));
      fig._ro.observe(fig);
    } catch (_) {}
  }
  fig._o = o;
  if (fig._i != null) fig._i = Math.min(fig._i, o.series[0].vals.length - 1);
  cancelAnimationFrame(fig._raf);
  if (!fig._cur || REDUCE()) {
    fig._cur = tgt;
    return lcRender(fig);
  }
  // move from what is on screen now to the new values; a different number of points is resampled first
  const from = fig._cur,
    n = tgt.vals[0].length,
    rs = (a) =>
      Array.from({ length: n }, (_, i) => {
        const x = n > 1 ? (i * (a.length - 1)) / (n - 1) : 0,
          j = Math.floor(x),
          f = x - j;
        return a[j] + (a[Math.min(j + 1, a.length - 1)] - a[j]) * f;
      });
  const v0 = tgt.vals.map((_, k) => rs(from.vals[k] || from.vals[0])),
    t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 320),
      e = 1 - Math.pow(1 - k, 3);
    fig._cur = {
      mx: from.mx + (tgt.mx - from.mx) * e,
      vals: tgt.vals.map((v, s) => v.map((y, i) => v0[s][i] + (y - v0[s][i]) * e)),
    };
    lcRender(fig);
    if (k < 1) fig._raf = requestAnimationFrame(step);
  };
  fig._raf = requestAnimationFrame(step);
}
function lcRender(fig) {
  const o = fig._o,
    c = fig._cur,
    svg = fig.firstChild,
    tip = fig.lastChild,
    W = fig.clientWidth,
    H = fig.clientHeight;
  if (!W || !c) return;
  const p = (fig._p = { l: 14, r: 14, t: 12, b: 26 }),
    n = c.vals[0].length - 1,
    rtl = document.documentElement.dir === 'rtl';
  const X = (i) => {
      const f = n ? i / n : 0;
      return rtl ? W - p.r - (W - p.l - p.r) * f : p.l + (W - p.l - p.r) * f;
    },
    Y = (v) => H - p.b - ((H - p.t - p.b) * v) / c.mx;
  const line = (v) => v.map((y, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(y).toFixed(1)}`).join('');
  let g = `<line x1="${p.l}" x2="${W - p.r}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line)"/>`;
  o.series.forEach((s, k) => {
    const v = c.vals[k];
    if (s.area)
      g += `<path d="${line(v)}L${X(n)} ${Y(0)}L${X(0)} ${Y(0)}Z" fill="${s.color}" opacity=".13"/>`;
    g += `<path d="${line(v)}" fill="none" stroke="${s.color}" stroke-width="${s.dash ? 2 : 3}" stroke-linejoin="round" stroke-linecap="round"${s.dash ? ' stroke-dasharray="5 5"' : ''}/>`;
  });
  const step = n > 8 ? Math.ceil(n / 5) : 1;
  for (let i = 0; i <= n; i++)
    if (i % step === 0 || i === n) {
      const a = i === 0 ? (rtl ? 'end' : 'start') : i === n ? (rtl ? 'start' : 'end') : 'middle';
      g += `<text x="${X(i)}" y="${H - 6}" text-anchor="${a}" font-size="12" fill="var(--mute)">${o.xl(i)}</text>`;
    }
  const i = fig._i;
  if (i != null) {
    g += `<line x1="${X(i)}" x2="${X(i)}" y1="${p.t}" y2="${Y(0)}" stroke="var(--mute)" stroke-dasharray="3 3"/>`;
    o.series.forEach((s, k) => {
      g += `<circle cx="${X(i)}" cy="${Y(c.vals[k][i])}" r="5" fill="${s.color}" stroke="var(--soft)" stroke-width="2"/>`;
    });
    tip.innerHTML = `<b>${o.tt(i)}</b>${o.series.map((s) => `<span><i style="background:${s.color}"></i>${s.name}<b>${o.fmt(s.vals[i])}</b></span>`).join('')}`;
    tip.hidden = false;
    const tw = tip.offsetWidth,
      x = Math.max(4, Math.min(W - tw - 4, X(i) - tw / 2));
    tip.style.left = x + 'px';
  } else {
    tip.hidden = true;
    tip.textContent = '';
  }
  svg.innerHTML = g;
}
