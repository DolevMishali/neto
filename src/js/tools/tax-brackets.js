// Tool: income tax brackets.
/* ===== income tax brackets ===== */
const TX = { g: 12000, pts: 2.25 };
const brkTxt = (r) =>
  r.to === Infinity
    ? `מעל ${nf0(r.from)} ₪`
    : r.from
      ? `${nf0(r.from + 1)} עד ${nf0(r.to)} ₪`
      : `עד ${nf0(r.to)} ₪`;
function taxPage() {
  const R = incomeTax(TX.g, TX.pts);
  app.innerHTML = `${backBtn('tools', 'כלים')}
  <div class="band" style="--c:var(--work)"><h1>מדרגות מס הכנסה</h1><p>איך מחושב מס ההכנסה על השכר, מדרגה אחרי מדרגה.</p></div>
  <section class="tbox">${rng('data-tx="g"', 'g', 'הכנסה חייבת במס בחודש', 0, 70000, 100, TX.g)}
   <label class="fld"><span>נקודות זיכוי</span><input type="number" inputmode="decimal" min="0" max="20" step=".25" data-tx="pts" value="${esc(TX.pts)}"><small>לרוב התושבים 2.25, לנשים 2.75. עוד נקודות לפי טופס 101.</small></label></section>
  <section class="tbox"><h2 id="txH"></h2><div class="kpis" id="txK"></div>
   <ul class="brks">${R.rows.map((r, i) => `<li data-b="${i}"><span class="bt"><b>${Math.round(r.r * 100)}%</b><span>${brkTxt(r)}</span></span><span class="bb"><i></i></span><span class="bv"></span></li>`).join('')}</ul>
   <p class="hint" id="txM"></p>
   <p class="note-s">רק מס הכנסה, בלי ביטוח לאומי ומס בריאות, ובלי זיכויים נוספים כמו הזיכוי על הפקדה לפנסיה. ${RATES.tax.note}</p>
   <p class="note-s">מקור: <a href="${RATES.tax.url}" target="_blank" rel="noopener">${RATES.tax.src}</a>. בתוקף ${RATES.tax.eff}. <a href="#privacy">כל המספרים ומקורותיהם</a></p></section>
  <a class="rowlink" href="#topic-tax"><span>לשיעור על מס הכנסה</span>${CHEV}</a>
  <a class="rowlink" href="#tool-refund"><span>מגיע לי החזר מס?</span>${CHEV}</a>
  <p class="disc">מידע כללי, נכון לדצמבר 2026. לא ייעוץ מס.</p>`;
  txRes();
}
function txRes() {
  if (!$('txH')) return;
  const R = incomeTax(TX.g, TX.pts),
    up = incomeTax(TX.g + 1000, TX.pts).tax - R.tax;
  $('txH').textContent = `מס הכנסה בחודש: ${nf0(R.tax)} ₪`;
  $('txK').innerHTML =
    `<div><b>${nf0(R.before)} ₪</b><span>לפני נקודות זיכוי</span></div><div><b>${nf0(Math.round(R.before) - Math.round(R.tax))} ₪</b><span>חוסכות נקודות הזיכוי</span></div><div><b>${(R.avg * 100).toFixed(1)}%</b><span>שיעור המס הממוצע</span></div>`;
  R.rows.forEach((r, i) => {
    const li = app.querySelector(`.brks [data-b="${i}"]`);
    if (!li) return;
    const w = r.to === Infinity ? 20000 : r.to - r.from;
    li.classList.toggle('on', r.inB > 0);
    li.classList.toggle('top', r.inB > 0 && (i === R.rows.length - 1 || !R.rows[i + 1].inB));
    li.querySelector('.bb i').style.transform = `scaleX(${Math.min(1, r.inB / w).toFixed(3)})`;
    li.querySelector('.bv').textContent = r.inB ? `${nf0(r.tax)} ₪` : '';
  });
  $('txM').textContent = R.g
    ? `המדרגה הגבוהה שלך היא ${Math.round(R.marg * 100)}%, והיא חלה רק על השקלים שמעל הסף שלה, לא על כל השכר. מ-1,000 ₪ נוספים בברוטו ילכו למס הכנסה כ-${nf0(up)} ₪.`
    : '';
}
let txF = 0;
app.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.tx;
  if (!k) return;
  let v = +e.target.value;
  if (!isFinite(v) || v < 0) v = 0;
  if (k === 'pts') v = Math.min(20, v);
  TX[k] = v;
  if (k === 'g') {
    const t = rngTxt('g', v);
    $('o-g').textContent = t;
    e.target.setAttribute('aria-valuetext', t);
  }
  cancelAnimationFrame(txF);
  txF = requestAnimationFrame(txRes);
});
// show the value the maths used (clamped to 0..20) once the field is left
app.addEventListener('change', (e) => {
  if (e.target.dataset && e.target.dataset.tx === 'pts') e.target.value = TX.pts;
});
