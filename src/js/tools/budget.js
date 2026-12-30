// Tool: monthly budget.
/* ===== monthly budget ===== */
const BGR = [
  ['rent', 'שכר דירה או משכנתא', 0],
  ['food', 'אוכל וסופר', 0],
  ['trans', 'תחבורה ודלק', 0],
  ['bills', 'חשבונות: חשמל, מים, ארנונה', 0],
  ['phone', 'טלפון ואינטרנט', 0],
  ['fun', 'בילויים ומסעדות', 1],
  ['subs', 'מנויים וקניות', 1],
  ['save', 'חיסכון', 2],
];
function budgetPage() {
  const B = S.bud || (S.bud = { inc: '', v: {} });
  app.innerHTML = `${backBtn('tools', 'כלים')}<div class="ph" style="padding-top:8px"><div><h1>תקציב חודשי</h1><p>כמה נכנס, כמה יוצא, ומה נשאר</p></div></div>
 <section class="tbox"><label class="fld"><span>הכנסה נטו בחודש (₪)</span><input data-bg="inc" inputmode="numeric" value="${esc(B.inc)}" placeholder="למשל 9,000"></label>
  <h2 style="margin:16px 0 4px">הוצאות</h2>${BGR.map(([k, t]) => `<label class="erow"><span>${t}</span><input data-bg="${k}" inputmode="numeric" value="${esc(B.v[k] || '')}" placeholder="0"></label>`).join('')}
  <p class="hint">${ACCT ? 'התקציב נשמר רק במכשיר הזה ולא נשלח לחשבון. הוא לא יופיע במכשיר אחר, ויציאה מהחשבון מוחקת אותו מכאן.' : 'הכול נשמר רק במכשיר שלך.'}</p></section>
 <div id="bgRes" aria-live="polite"></div>`;
  bgRes();
}
function bgRes() {
  const el = $('bgRes');
  if (!el) return;
  const B = S.bud,
    inc = num(B.inc) || 0,
    g = [0, 0, 0];
  BGR.forEach(([k, , x]) => (g[x] += num(B.v[k]) || 0));
  const tot = g[0] + g[1] + g[2],
    left = inc - tot;
  if (!inc) {
    el.innerHTML = `<div class="tbox"><p class="hint" style="margin:0">הזינו הכנסה כדי לראות את התמונה.</p></div><a class="rowlink" href="#topic-budget"><span>שיעור: תקציב בשיטת 50/30/20</span>${CHEV}</a>`;
    return;
  }
  const pc = (x) => Math.round((100 * x) / inc),
    fl = [];
  if (left < 0)
    fl.push(
      flag(
        'bad',
        `<b>יוצא יותר ממה שנכנס:</b> חסרים ${nf0(-left)} ₪ בחודש. התחילו מההוצאות שהכי קל לקצץ, כמו מנויים.`,
      ),
    );
  else if (left > 0)
    fl.push(
      flag(
        'ok',
        `<b>נשארים ${nf0(left)} ₪ בחודש.</b> שווה להעביר אותם לחיסכון בהוראת קבע, מיד אחרי המשכורת.`,
      ),
    );
  if (pc(g[0]) > 60)
    fl.push(flag('warn', `<b>ההוצאות הקבועות גבוהות:</b> ${pc(g[0])}% מההכנסה. הכלל המקובל הוא עד כ-50%.`));
  if (pc(g[2]) < 10)
    fl.push(flag('warn', `<b>החיסכון נמוך:</b> ${pc(g[2])}% מההכנסה. נסו להגיע ל-10% לפחות, ובהמשך ל-20%.`));
  el.innerHTML = `<div class="res"><span class="lbl">${left >= 0 ? 'נשאר בסוף החודש' : 'חסר בסוף החודש'}</span><div class="big" style="color:${left >= 0 ? 'var(--ok)' : 'var(--bad)'}"><span data-count="${Math.abs(Math.round(left))}" data-suf=" ₪">0 ₪</span></div>
  <div class="bsplit" role="img" aria-label="חלוקת ההכנסה: ${pc(g[0])}% צרכים, ${pc(g[1])}% רצונות, ${pc(g[2])}% חיסכון"><i style="width:${Math.min(100, pc(g[0]))}%;background:var(--work)"></i><i style="width:${Math.min(100, pc(g[1]))}%;background:var(--home)"></i><i style="width:${Math.min(100, pc(g[2]))}%;background:var(--save)"></i></div>
  <div class="kv2"><span>צרכים (היעד: עד 50%)</span><b>${pc(g[0])}% · ${nf0(g[0])} ₪</b></div><div class="kv2"><span>רצונות (היעד: עד 30%)</span><b>${pc(g[1])}% · ${nf0(g[1])} ₪</b></div><div class="kv2"><span>חיסכון (היעד: 20%)</span><b>${pc(g[2])}% · ${nf0(g[2])} ₪</b></div>
  ${fl.join('')}</div>
 <a class="rowlink" href="#topic-budget"><span>שיעור: תקציב בשיטת 50/30/20</span>${CHEV}</a>`;
  countUp(el);
}
let bgT = null;
app.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.bg;
  if (!k) return;
  if (k === 'inc') S.bud.inc = e.target.value;
  else S.bud.v[k] = e.target.value;
  clearTimeout(bgT);
  bgT = setTimeout(() => {
    save();
    bgRes();
  }, 300);
});
