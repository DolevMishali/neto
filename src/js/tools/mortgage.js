// Tool: mortgage calculator.
/* ===== mortgage calculator ===== */
const MG = { price: '2000000', eq: '500000', inc: '22000', y: 1, rate: String(RATES.mortgageAvg.v), type: 0 };
const MGY = [20, 25, 30];
/** @type {any[][]} */
const MGT = [
  ['דירה יחידה', RATES.ltv.v[0]],
  ['דירה חלופית', RATES.ltv.v[1]],
  ['דירה להשקעה', RATES.ltv.v[2]],
];
function mortgagePage() {
  app.innerHTML = `${backBtn('tools', 'כלים')}<div class="ph" style="padding-top:8px"><div><h1>מחשבון משכנתא</h1><p>כמה אפשר לקחת, ומה ההחזר החודשי</p></div></div>
 <section class="tbox"><div class="fgrid">
  <label class="fld"><span>מחיר הדירה (₪)</span><input data-mg="price" inputmode="numeric" value="${esc(MG.price)}"></label>
  <label class="fld"><span>הון עצמי (₪)</span><input data-mg="eq" inputmode="numeric" value="${esc(MG.eq)}"></label>
  <label class="fld"><span>הכנסה פנויה בחודש (₪)</span><input data-mg="inc" inputmode="numeric" value="${esc(MG.inc)}"></label>
  <label class="fld"><span>ריבית שנתית ממוצעת (%)</span><input data-mg="rate" inputmode="decimal" value="${esc(MG.rate)}"></label>
  <div class="fld wide"><span>סוג הדירה</span>${seg(
    'סוג הדירה',
    MGT.map((x) => x[0]),
    MG.type,
  )
    .replace(/data-iv="[^"]*" /g, '')
    .replace(/data-v=/g, 'data-mgt=')}</div>
  <div class="fld wide"><span>תקופה</span>${seg(
    'תקופה',
    MGY.map((y) => y + ' שנים'),
    MG.y,
  )
    .replace(/data-iv="[^"]*" /g, '')
    .replace(/data-v=/g, 'data-mgy=')}</div>
 </div>${fillRates(`<p class="hint">הריבית הממוצעת על משכנתאות חדשות הייתה כ-{{R:mortgageAvg}} ({{E:mortgageAvg}}), לפי בנק ישראל. הריבית שלך תלויה בבנק, בתמהיל ובאחוז המימון.</p>`)}</section>
 <div id="mgRes" aria-live="polite"></div>`;
  mgRes();
}
function mgRes() {
  const el = $('mgRes');
  if (!el) return;
  const P = num(MG.price) || 0,
    E = num(MG.eq) || 0,
    I = num(MG.inc) || 0,
    r = (num(MG.rate) || 0) / 100 / 12,
    n = MGY[MG.y] * 12,
    cap = MGT[MG.type][1];
  const loan = Math.max(0, P - E),
    max = P * cap,
    pmt = payment(loan, r, n),
    tot = pmt * n,
    pti = I ? pmt / I : 0;
  if (!P) {
    el.innerHTML = '';
    return;
  }
  const fl = [];
  if (loan > max)
    fl.push(
      flag(
        'bad',
        `<b>ההון העצמי לא מספיק.</b> ל${MGT[MG.type][0]} הבנק מממן עד ${Math.round(cap * 100)}%, כלומר עד ${nf0(max)} ₪. צריך הון עצמי של לפחות ${nf0(P - max)} ₪.`,
      ),
    );
  else
    fl.push(
      flag(
        'ok',
        `<b>אחוז המימון תקין:</b> ${Math.round((100 * loan) / P)}% מהמחיר, מתוך מקסימום של ${Math.round(cap * 100)}%.`,
      ),
    );
  if (I) {
    if (pti > rateNum('ptiMax'))
      fl.push(
        flag(
          'bad',
          fillRates(
            `<b>ההחזר גבוה מדי:</b> ${Math.round(pti * 100)}% מההכנסה הפנויה. לפי כללי בנק ישראל המקסימום הוא {{R:ptiMax}}.`,
          ),
        ),
      );
    else if (pti > 0.4)
      fl.push(
        flag(
          'warn',
          `<b>ההחזר גבוה:</b> ${Math.round(pti * 100)}% מההכנסה. רוב הבנקים מעדיפים עד כ-40%, ושווה להשאיר מרווח לשינויי ריבית.`,
        ),
      );
    else fl.push(flag('ok', `<b>ההחזר סביר:</b> ${Math.round(pti * 100)}% מההכנסה הפנויה.`));
  }
  el.innerHTML = `<div class="res"><span class="lbl">החזר חודשי משוער</span><div class="big"><span data-count="${Math.round(pmt)}" data-suf=" ₪">0 ₪</span></div>
  <div style="margin-top:10px"><div class="kv2"><span>גובה המשכנתא</span><b>${nf0(loan)} ₪</b></div><div class="kv2"><span>סך הכול תחזיר</span><b>${nf0(tot)} ₪</b></div><div class="kv2"><span>מזה ריבית</span><b>${nf0(tot - loan)} ₪</b></div></div>
  ${fl.join('')}</div>
 <div class="tbox"><h2>מה עוד לקחת בחשבון</h2><p class="hint" style="margin:0">החישוב לפי ריבית קבועה אחת. משכנתא אמיתית בנויה מכמה מסלולים, ובמסלול פריים או צמוד ההחזר יכול להשתנות. מעבר להון העצמי צריך גם כסף לעורך דין, שמאי, מס רכישה (אם יש) ומעבר דירה.</p></div>
 <a class="rowlink" href="#topic-mortgage"><span>שיעור: משכנתא, מסלולים וסיכונים</span>${CHEV}</a>
 ${srcLine('mortgageAvg', 'ltv')}
 <p class="disc">הערכה לצורכי לימוד. ההצעה בפועל נקבעת בבנק.</p>`;
  countUp(el);
}
let mgT = null;
app.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.mg;
  if (!k) return;
  MG[k] = e.target.value;
  clearTimeout(mgT);
  mgT = setTimeout(mgRes, 250);
});
app.addEventListener('click', (e) => {
  const t = e.target.closest('[data-mgt]');
  if (t) {
    MG.type = +t.dataset.mgt;
    t.parentNode.querySelectorAll('[data-mgt]').forEach((b) => b.setAttribute('aria-checked', b === t));
    mgRes();
    return;
  }
  const y = e.target.closest('[data-mgy]');
  if (y) {
    MG.y = +y.dataset.mgy;
    y.parentNode.querySelectorAll('[data-mgy]').forEach((b) => b.setAttribute('aria-checked', b === y));
    mgRes();
  }
});
