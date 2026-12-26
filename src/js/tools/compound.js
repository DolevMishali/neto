// Tool: compound interest explorer.
/* ===== compound interest explorer ===== */
const CP = { lump: 10000, mo: 500, y: 20, r: 4, late: 1 };
const rng = (o, k, t, min, max, st, v) =>
  `<label class="rng"><span class="rl"><span>${t}</span><output id="o-${k}">${rngTxt(k, v)}</output></span><input type="range" aria-label="${t}" ${o} min="${min}" max="${max}" step="${st}" value="${esc(v)}" aria-valuetext="${rngTxt(k, v)}"></label>`;
function rngTxt(k, v) {
  return k === 'r'
    ? v + '%'
    : k === 'y'
      ? +v === 1
        ? 'שנה'
        : v + ' שנים'
      : k === 'pts'
        ? String(v)
        : nf0(+v) + ' ₪';
}
function compoundPage() {
  app.innerHTML = `${backBtn('tools', 'כלים')}
  <div class="band" style="--c:var(--save)"><h1>ריבית דריבית</h1><p>מזיזים את הסליידרים ורואים מה הזמן והתשואה עושים לחיסכון.</p></div>
  <section class="tbox">${rng('data-cp="lump"', 'lump', 'סכום התחלתי', 0, 200000, 1000, CP.lump)}${rng('data-cp="mo"', 'mo', 'הפקדה חודשית', 0, 5000, 50, CP.mo)}${rng('data-cp="y"', 'y', 'לכמה זמן', 1, 40, 1, CP.y)}${rng('data-cp="r"', 'r', 'תשואה שנתית (הנחה)', 0, 10, 0.5, CP.r)}
   <button class="setr cpsw" role="switch" aria-checked="${!!CP.late}" data-cplate="1"><span>להשוות להתחלה מאוחרת<small>אותן הפקדות, אבל מתחילים 5 שנים אחר כך</small></span><span class="sw" aria-hidden="true"></span></button></section>
  <section class="tbox"><h2 id="cpH"></h2><div class="kpis" id="cpK"></div>
   <div class="fig" id="cpFig" role="img" aria-label="גרף: שווי החיסכון לאורך השנים"></div><ul class="legend" id="cpL"></ul><p class="hint" id="cpLate"></p>
   <p class="note-s">התשואה כאן היא הנחה להמחשה, אחרי דמי ניהול ולפני מס. זו לא תחזית ולא המלצה, והשקעות יכולות גם לרדת. אפשר להזיז את האצבע על הגרף כדי לראות כל שנה.</p></section>
  <a class="rowlink" href="#topic-compound"><span>לשיעור על ריבית דריבית</span>${CHEV}</a>
  <a class="rowlink" href="#tool-invest"><span>במה לחסוך? המוצרים שמתאימים לטווח</span>${CHEV}</a>
  <p class="disc">כלי לימודי. החישוב: הפקדה בתחילת התקופה, הפקדות חודשיות וריבית שנצברת כל חודש.</p>`;
  cpRes();
}
function cpRes() {
  const fig = $('cpFig');
  if (!fig) return;
  const { lump, mo, y, r } = CP,
    R = r / 100,
    ys = [...Array(y + 1).keys()];
  const dep = ys.map((i) => lump + mo * 12 * i),
    val = ys.map((i) => fv(lump, mo, R, i)),
    late = CP.late && y > 5 ? ys.map((i) => (i < 5 ? 0 : fv(lump, mo, R, i - 5))) : null;
  const fin = val[y],
    d = dep[y],
    gr = fin - d;
  $('cpH').textContent = `בעוד ${rngTxt('y', y)}: ${nf0(fin)} ₪`;
  $('cpK').innerHTML =
    `<div><b>${nf0(d)} ₪</b><span>הפקדתם</span></div><div><b>${nf0(gr)} ₪</b><span>רווח מהריבית</span></div><div><b>${fin ? Math.round((100 * gr) / fin) : 0}%</b><span>מהסכום הוא רווח</span></div>`;
  /** @type {any[]} */
  const S2 = [
    { name: 'הפקדות', color: 'var(--mute)', vals: dep, dash: 1 },
    { name: 'שווי החיסכון', color: 'var(--save)', vals: val, area: 1 },
  ];
  if (late) S2.push({ name: 'מתחילים 5 שנים אחר כך', color: 'var(--xp)', vals: late });
  lineChart(fig, {
    series: S2,
    xl: (i) => (i ? String(i) : 'היום'),
    tt: (i) => (i ? 'שנה ' + i : 'היום'),
    fmt: (v) => nf0(v) + ' ₪',
  });
  $('cpL').innerHTML = S2.map(
    (s) => `<li><i style="background:${s.color}"></i>${s.name}<b>${nf0(s.vals[y])} ₪</b><span></span></li>`,
  ).join('');
  $('cpLate').textContent = late
    ? `התחלה 5 שנים מאוחר יותר: ${nf0(late[y])} ₪, כלומר ${nf0(fin - late[y])} ₪ פחות. רוב ההפרש הוא ריבית שלא הספיקה להצטבר.`
    : '';
}
let cpF = 0;
app.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.cp;
  if (!k) return;
  CP[k] = +e.target.value;
  const t = rngTxt(k, CP[k]);
  $('o-' + k).textContent = t;
  e.target.setAttribute('aria-valuetext', t);
  cancelAnimationFrame(cpF);
  cpF = requestAnimationFrame(cpRes);
}); // recalculated on the next frame while dragging
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cplate]');
  if (!b) return;
  CP.late = CP.late ? 0 : 1;
  b.setAttribute('aria-checked', !!CP.late);
  cpRes();
});
