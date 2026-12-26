// Tool: retirement calculator.
/* ===== retirement calculator ===== */
const RT = { g: 'm', by: '1972', bal: '600000', sal: '14000', r: 1, ins: '35', need: '', sing: 1 };
/** @type {any[][]} */
const RTR = [
  [2, 'זהירה, 2%'],
  [3.5, 'ממוצעת, 3.5%'],
  [5, 'אופטימית, 5%'],
];
const BL26 = { base: RATES.blSenior.v, test: RATES.blTest.v, top: RATES.blTestTop.v };
const EX26 = { rate: RATES.pensionExempt.v, cap: RATES.pensionCap.v };
const ageTxt = (a) => {
  const y = Math.floor(a + 1e-9),
    m = Math.round((a - y) * 12);
  return m ? `${y} ו-${m} חודשים` : `${y}`;
};
const FAC = {
  60: 215,
  61: 211,
  62: 204,
  63: 200,
  64: 196,
  65: 193,
  66: 190,
  67: 188,
  68: 185,
  69: 181,
  70: 177,
};
const factor = (a, g) => FAC[a] + (g === 'f' ? 4 : 0);
function rtCalc() {
  const by = parseInt(RT.by, 10),
    g = RT.g,
    bal0 = num(RT.bal) || 0,
    sal = num(RT.sal) || 0,
    rr = RTR[RT.r][0] / 100,
    ins = Math.max(0, Math.min(60, num(RT.ins) || 0));
  const now = new Date().getFullYear(),
    cur = now - by,
    legal = legalAge(g, by),
    dep = sal * rateNum('pensionTotal'),
    mr = Math.pow(1 + rr, 1 / 12) - 1;
  const need = num(RT.need) || Math.round((sal * 0.7) / 100) * 100;
  const blFull = BL26.base * (1 + Math.min(50, Math.max(0, ins * 2)) / 100);
  const LE = g === 'm' ? 84 : 87;
  const rows = [];
  for (let A = 60; A <= 70; A++) {
    if (A < cur) continue;
    const months = Math.max(0, Math.round((A - cur) * 12));
    let b = bal0;
    for (let i = 0; i < months; i++) b = b * (1 + mr) + dep;
    const f = factor(A, g),
      pen = b / f;
    let blStart = Math.max(legal, A < legal ? legal : legal),
      bonus = 0;
    if (A > legal && sal > BL26.test) {
      blStart = Math.min(A, 70);
      bonus = 0.05 * (blStart - legal);
    }
    const bl = blFull * (1 + bonus);
    const steady = pen + bl,
      bridge = A < legal ? legal - A : 0;
    const exempt = Math.min(pen, EX26.cap * EX26.rate);
    rows.push({
      A,
      b,
      f,
      pen,
      bl,
      blStart,
      bonus,
      steady,
      bridge,
      exempt,
      life: pen * 12 * (LE - A) + bl * 12 * (LE - blStart),
    });
  }
  let rec = rows.find((r) => r.steady >= need && (r.A >= legal || r.pen >= need));
  const gap = !rec;
  if (!rec) rec = rows[rows.length - 1];
  return { by, g, cur, legal, dep, need, blFull, rows, rec, gap, LE, sal, ins };
}
function retirePage() {
  app.innerHTML = `${backBtn('topic-pension', 'פנסיה')}
 <div class="band" style="--c:var(--daily)"><h1>מחשבון פרישה</h1><p>כמה הכנסה צפויה בכל גיל פרישה, ובאיזה גיל התחזית מגיעה ליעד שהזנת</p></div>
 <p class="disc top" role="note">הערכה לצורכי לימוד בלבד, לא ייעוץ פנסיוני. לפני החלטה על מועד פרישה, בקשו מהקרן סימולציה עם המקדם שלכם ושקלו ייעוץ פנסיוני מורשה.</p>
 <section class="tbox"><div class="fgrid">
  <div class="fld wide"><span class="flab">מגדר (קובע את גיל הפרישה בחוק)</span>${seg(
    'מגדר',
    ['גבר', 'אישה'],
    RT.g === 'm' ? 0 : 1,
  )
    .replace(/data-iv="[^"]*" /g, '')
    .replace(/data-v=/g, 'data-rtg=')}</div>
  <label class="fld"><span class="flab">שנת לידה</span><input data-rt="by" type="number" inputmode="numeric" min="1945" max="2008" value="${esc(RT.by)}"></label>
  <label class="fld"><span class="flab">שכר ברוטו בחודש (₪)</span><input data-rt="sal" inputmode="numeric" value="${esc(RT.sal)}"></label>
  <label class="fld"><span class="flab">כמה צברת היום בפנסיה (₪)</span><input data-rt="bal" inputmode="numeric" value="${esc(RT.bal)}"><small>בדוח השנתי או ב"הר הכסף"</small></label>
  <label class="fld"><span class="flab">שנות ביטוח בביטוח לאומי</span><input data-rt="ins" type="number" inputmode="numeric" min="0" max="60" value="${esc(RT.ins)}"><small>משפיע על תוספת הוותק</small></label>
  <label class="fld wide"><span class="flab">כמה תצטרך בחודש בפרישה (₪, לא חובה)</span><input data-rt="need" inputmode="numeric" value="${esc(RT.need)}" placeholder="אם ריק: 70% מהשכר"></label>
  <div class="fld wide"><span class="flab">תשואה שנתית ריאלית, אחרי דמי ניהול</span>${seg(
    'תשואה',
    RTR.map((x) => x[1]),
    RT.r,
  )
    .replace(/data-iv="[^"]*" /g, '')
    .replace(/data-v=/g, 'data-rtr=')}</div>
 </div></section>
 <section id="rtRes" aria-live="polite"></section>`;
  rtResults();
}
function rtResults() {
  const el = $('rtRes');
  if (!el) return;
  const by = parseInt(RT.by, 10);
  if (!(by >= 1945 && by <= 2008)) {
    el.innerHTML = `<div class="tbox"><p>הזינו שנת לידה בין 1945 ל-2008.</p></div>`;
    return;
  }
  if (!num(RT.bal) && !num(RT.sal)) {
    el.innerHTML = `<div class="tbox"><p>הזינו שכר חודשי או סכום שכבר נצבר, כדי לראות תחזית.</p></div>`;
    return;
  }
  const R = rtCalc();
  if (!R.rows.length) {
    el.innerHTML = `<div class="tbox"><p>לפי שנת הלידה כבר עברת את גיל 70. המחשבון בודק פרישה בין 60 ל-70. כדאי לבדוק מול הקרן את הקצבה בפועל.</p></div>`;
    return;
  }
  const rec = R.rec,
    L = R.legal,
    legalRow = R.rows.find((r) => r.A >= Math.ceil(L - 1e-9)) || R.rows[0];
  const early = R.rows.find((r) => r.A === 60);
  const yr =
    R.rows.length > 1 ? (R.rows[R.rows.length - 1].steady - R.rows[0].steady) / (R.rows.length - 1) : 0;
  let head, why;
  if (R.gap) {
    head = `גם בגיל 70 ההכנסה צפויה להיות נמוכה מהיעד`;
    why = `ביעד של ${nf0(R.need)} ₪ בחודש, הפער בגיל 70 הוא כ-${nf0(R.need - rec.steady)} ₪. שווה לבדוק: הגדלת הפקדות (גם הפקדה עצמאית מזכה בהטבת מס), הורדת דמי ניהול, או יעד הוצאות נמוך יותר.`;
  } else if (rec.A < L) {
    head = `הגיל הראשון שבו התחזית מגיעה ליעד שהזנת: ${rec.A}`;
    why = `הקצבה לבדה (${nf0(rec.pen)} ₪) מכסה את היעד גם בשנים עד גיל הפרישה, כשעדיין אין קצבת אזרח ותיק ואין פטור ממס. זכרו שהקצבה תישאר נמוכה יותר לכל החיים לעומת פרישה בגיל ${ageTxt(L)}.`;
  } else if (rec.A <= Math.ceil(L)) {
    head = `התחזית מגיעה ליעד שהזנת בגיל הפרישה, ${ageTxt(L)}`;
    why = `בגיל הזה מתחברים יחד הקצבה, קצבת אזרח ותיק והפטור ממס, וההכנסה הצפויה (${nf0(rec.steady)} ₪) מכסה את היעד.`;
  } else {
    head = `הגיל הראשון שבו התחזית מגיעה ליעד שהזנת: ${rec.A}`;
    why = `זה הגיל הראשון שבו ההכנסה הצפויה (${nf0(rec.steady)} ₪) מגיעה ליעד של ${nf0(R.need)} ₪. כל שנת עבודה נוספת מגדילה את הצבירה ומורידה את המקדם${R.sal > BL26.test ? ', ואם דוחים את קצבת אזרח ותיק, היא מקבלת תוספת של 5% לשנה' : ''}.`;
  }
  const mx = Math.max(R.need, ...R.rows.map((r) => r.steady)) * 1.1,
    W = 320,
    H = 170,
    bw = W / R.rows.length;
  const y = (v) => H - (v / mx) * H;
  const bars = R.rows
    .map((r, i) => {
      const x = i * bw + 4,
        w = bw - 8,
        hp = (r.pen / mx) * H,
        hb = (r.bl / mx) * H;
      return `<g><rect x="${x}" y="${y(r.pen)}" width="${w}" height="${hp}" rx="3" fill="var(--save)" ${r === rec ? '' : 'opacity=".55"'}/><rect x="${x}" y="${y(r.steady)}" width="${w}" height="${hb}" rx="3" fill="var(--xp)" ${r === rec ? '' : 'opacity=".55"'}/><text x="${x + w / 2}" y="${H + 16}" text-anchor="middle" font-size="11" fill="currentColor" ${r === rec ? 'font-weight="700"' : ''}>${r.A}</text></g>`;
    })
    .join('');
  el.innerHTML = fillRates(`<div class="tbox rtrec">
  <span class="tag">תחזית לפי המספרים שהזנת</span>
  <h2>${head}</h2><p>${why}</p>
  <div class="kpis"><div><b>${ageTxt(L)}</b><span>גיל הפרישה בחוק שלך</span></div><div><b>${nf0(rec.steady)} ₪</b><span>הכנסה חודשית צפויה בגיל ${rec.A}</span></div><div><b>${nf0(R.need)} ₪</b><span>היעד החודשי</span></div></div>
 </div>
 <div class="tbox"><h2>כמה תקבל בכל גיל פרישה</h2>
  <svg class="chart" viewBox="0 0 ${W} ${H + 24}" role="img" aria-label="הכנסה חודשית צפויה לפי גיל פרישה, מגיל ${R.rows[0].A} עד 70" style="direction:ltr">
   ${bars}<line x1="0" x2="${W}" y1="${y(R.need)}" y2="${y(R.need)}" stroke="var(--work)" stroke-width="2" stroke-dasharray="5 4"/>
  </svg>
  <div class="legend"><span><i style="background:var(--save)"></i>קצבה מהקרן</span><span><i style="background:var(--xp)"></i>קצבת אזרח ותיק</span><span><i class="dash"></i>היעד שלך</span></div>
  <p class="mut">הציר התחתון: גיל הפרישה. בממוצע, כל שנה נוספת מוסיפה כ-${nf0(yr)} ₪ בחודש.</p>
  <div class="tscroll"><table class="rt"><thead><tr><th>גיל</th><th>צבירה</th><th>מקדם</th><th>קצבה</th><th>אזרח ותיק</th><th>סה"כ</th></tr></thead><tbody>
  ${R.rows.map((r) => `<tr class="${r === rec ? 'on' : ''}"><td>${r.A}</td><td>${nf0(r.b / 1000)}K</td><td>${r.f}</td><td>${nf0(r.pen)}</td><td>${nf0(r.bl)}${r.bonus ? ` <small>+${Math.round(r.bonus * 100)}%</small>` : ''}${r.A < L ? ` <small>מגיל ${ageTxt(L)}</small>` : ''}</td><td><b>${nf0(r.steady)}</b></td></tr>`).join('')}
  </tbody></table></div>
 </div>
 <div class="tbox"><h2>מה כדאי לדעת לפני שמחליטים</h2>
  ${early && legalRow.pen > 0 ? `<div class="rline">${IC.warn}<p><b>פרישה בגיל 60:</b> קצבה של כ-${nf0(early.pen)} ₪, נמוכה בכ-${Math.round(100 * (1 - early.pen / legalRow.pen))}% מפרישה בגיל ${legalRow.A}. ${early.bridge ? `עד גיל הפרישה, כ-${Math.round(early.bridge)} שנים, אין קצבת אזרח ותיק ואין פטור ממס, ומנוכים ביטוח לאומי ובריאות מהקצבה.` : ''}</p></div>` : ''}
  <div class="rline">${IC.info}<p><b>פטור ממס:</b> מגיל הפרישה, עד כ-${nf0(EX26.cap * EX26.rate)} ₪ מהקצבה בחודש פטורים ממס ({{R:pensionExempt}} מתקרה של {{R:pensionCap}} ₪, נתוני {{A:pensionCap}}). מבקשים בטופס 161ד. משיכת פיצויים בפטור מקטינה את הפטור.</p></div>
  <div class="rline">${IC.info}<p><b>קצבת אזרח ותיק:</b> לפי ${R.blFull > BL26.base ? `${R.ins} שנות ביטוח` : 'הנתונים'}, כ-${nf0(R.blFull)} ₪ בחודש ליחיד. מי שממשיך לעבוד ומרוויח מעל ${nf0(BL26.test)} ₪ בחודש מקבל קצבה מופחתת, ומעל ${nf0(BL26.top)} ₪ הקצבה נדחית עד גיל 70. אפשר גם לוותר על קצבה מופחתת ולדחות. על כל שנת דחייה מקבלים 5% יותר לכל החיים.</p></div>
  <div class="rline">${IC.ok}<p><b>לא רק מספרים:</b> בריאות, עבודה שאתה אוהב, בן או בת זוג ותוחלת חיים במשפחה משפיעים לא פחות. מי שהבריאות שלו לא טובה עשוי להעדיף לפרוש מוקדם; מי שיכול ורוצה, מרוויח מכל שנה נוספת.</p></div>
 </div>
 <details class="tbox assum"><summary>ההנחות של המחשבון</summary><p>• הפקדה של {{R:pensionTotal}} מהשכר עד גיל הפרישה שבחרת, שכר קבוע במונחים ריאליים<br>• מקדמי המרה משוערים לקרן פנסיה חדשה עם 60% לבן או בת זוג: כ-188 בגיל 67 לגבר, כ-215 בגיל 60, וכ-4 נקודות יותר לאישה. המקדם שלך נקבע בתקנון הקרן<br>• קצבת אזרח ותיק {{A:blSenior}}: {{R:blSenior}} ₪ ליחיד, ועוד 2% לכל שנת ביטוח, עד 50% אחרי 25 שנים. בלי תוספת בן זוג ובלי השלמת הכנסה<br>• אם תמשיך לעבוד אחרי גיל הפרישה עם שכר מעל מבחן ההכנסות, הקצבה נדחית ומקבלת 5% לשנה. בשכר שמזכה בקצבה מופחתת, החישוב מניח שוויתרת עליה כדי לדחות<br>• סכומים ברוטו במונחי היום, לפני מס<br>• הגיל המודגש: הגיל המוקדם ביותר שבו ההכנסה הצפויה מגיעה ליעד, ובשנים שלפני גיל הפרישה הקצבה לבדה מכסה אותו. זה חישוב, לא המלצה</p>
 <p class="mut">מקורות: <a href="${KZP('גיל פרישה מעבודה')}" target="_blank" rel="noopener">כל זכות: גיל פרישה</a> · <a href="https://www.btl.gov.il/benefits/old_age/Pages/t-dchiyatkitsba.aspx" target="_blank" rel="noopener">ביטוח לאומי: תוספת דחייה</a> · <a href="${KZ('סל הפטור ממס לפורשים לפנסיה')}" target="_blank" rel="noopener">כל זכות: סל הפטור</a></p></details>`);
}
let rtT = null;
app.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.rt;
  if (!k) return;
  RT[k] = e.target.value;
  clearTimeout(rtT);
  rtT = setTimeout(rtResults, 250);
});
app.addEventListener('click', (e) => {
  const g = e.target.closest('[data-rtg]');
  if (g) {
    RT.g = g.dataset.rtg === '0' ? 'm' : 'f';
    g.parentNode.querySelectorAll('[data-rtg]').forEach((b) => b.setAttribute('aria-checked', b === g));
    rtResults();
    return;
  }
  const r = e.target.closest('[data-rtr]');
  if (r) {
    RT.r = +r.dataset.rtr;
    r.parentNode.querySelectorAll('[data-rtr]').forEach((b) => b.setAttribute('aria-checked', b === r));
    rtResults();
  }
});

function exLabel(h) {
  const W = 'דוגמה',
    M = 'דוגמה להרחבה';
  if (h === W) return M;
  if (h.startsWith(W + ':')) return M + h.slice(W.length);
  return M + ': ' + h;
}
