// Tool: payslip check (manual entry, analysis, guided tour lesson).
/* --- payslip check --- */
const FIELDS = [
  ['base', 'שכר יסוד / בסיס'],
  ['ot', 'שעות נוספות (סכום)'],
  ['travel', 'דמי נסיעות'],
  ['otherPay', 'תוספות אחרות'],
  ['gross', 'סה"כ ברוטו'],
  ['tax', 'מס הכנסה'],
  ['bl', 'ביטוח לאומי'],
  ['health', 'מס בריאות'],
  ['pen', 'פנסיה, חלק העובד'],
  ['hish', 'השתלמות, חלק העובד'],
  ['otherDed', 'ניכויים אחרים'],
  ['net', 'נטו לתשלום'],
  ['points', 'נקודות זיכוי'],
  ['scope', 'היקף משרה (%)'],
  ['hours', 'שעות עבודה בחודש'],
];
const SAMPLE = {
  base: 9000,
  ot: 370.88,
  travel: 450,
  gross: 9820.88,
  tax: 361,
  bl: 228.36,
  health: 358.3,
  pen: 540,
  hish: 225,
  net: 8108.22,
  points: 2.25,
  scope: 100,
  hours: 182,
};
const SL = { v: {}, adult: true, ran: false, msg: '', prev: '', rows: null, dq: '' };

function slipPage() {
  app.innerHTML = `${backBtn('', 'בית')}
  <div class="ph" style="padding-top:8px"><div><h1>בדיקת התלוש שלי</h1><p>מעלים תלוש או מזינים את המספרים, ועוברים עליו יחד.</p></div></div>
  <div class="priv"><i>${IC.lock}</i><p><b>הקובץ נשאר אצלך.</b> הכול מעובד בדפדפן במכשיר שלך. שום דבר לא נשלח לשרת, ושום דבר לא נשמר כשסוגרים את הדף.</p></div>
  <section class="tbox"><h2>1. העלאת תלוש <small>(לא חובה)</small></h2>
    <label class="drop" for="slipFile"><i>${IC.up}</i><b>בחירת קובץ PDF או תמונה</b><span>PDF מהמעסיק עובד הכי טוב</span></label>
    <input type="file" id="slipFile" accept="application/pdf,image/*" class="fileinp">
    <div id="slipPw"></div><p class="hint" id="slipMsg" aria-live="polite">${esc(SL.msg)}</p><div id="slipPrev" class="prev">${SL.prev}</div>
  </section>
  <section class="tbox"><h2>2. המספרים מהתלוש</h2>
    <p class="hint">שדה שלא מופיע בתלוש אפשר להשאיר ריק. <button class="linkbtn" id="slipSample">מילוי מספרים לדוגמה</button></p>
    <div class="fgrid">${FIELDS.map(([k, l]) => `<label class="fld"><span>${l}</span><input inputmode="decimal" autocomplete="off" data-f="${k}" value="${esc(SL.v[k] ?? '')}"></label>`).join('')}</div>
    <label class="chk"><input type="checkbox" id="slipAdult" ${SL.adult ? 'checked' : ''}> אני בן או בת 18 ומעלה</label>
    ${slipTermsHTML()}
    <button class="big-btn" id="slipGo">בדיקה</button>
    <button class="linkbtn slipclr" id="slipClear">מחיקת כל מה שהוזן</button>
  </section>
  <section id="slipRes"></section>`;
  $('slipRes').insertAdjacentHTML('afterend', slipAgentHTML() + slipDictHTML());
  app.querySelector('.tbox').insertAdjacentHTML('afterend', slipXrHTML() || '<div id="slipXr"></div>');
  if (SL.ran) slipResults();
}

function slipRead() {
  app.querySelectorAll('[data-f]').forEach((i) => (SL.v[i.dataset.f] = i.value.trim()));
  const a = $('slipAdult');
  if (a) SL.adult = a.checked;
  slipXRead();
}

function slipAnalyze() {
  const g = (k) => num(SL.v[k]);
  const base = g('base'),
    ot = g('ot') || 0,
    travel = g('travel') || 0,
    op = g('otherPay') || 0;
  let gross = g('gross');
  const pays = (base || 0) + ot + travel + op;
  if (gross == null && base != null) gross = pays;
  const tax = g('tax') || 0,
    bl = g('bl') || 0,
    health = g('health') || 0,
    pen = g('pen') || 0,
    hish = g('hish') || 0,
    od = g('otherDed') || 0;
  let net = g('net');
  const ded = ledgerSum([tax, bl, health, pen, hish, od]);
  if (net == null && gross != null) net = ledgerSum([gross, -ded]);
  const pts = g('points'),
    scope = g('scope'),
    hours = g('hours');
  const C = [];
  const L = (t, u) => `<a href="${u}" target="_blank" rel="noopener">${t} ${FW}</a>`;
  if (!gross) {
    // also 0: every share of gross below would divide by zero
    return { err: 'צריך לפחות שכר יסוד או ברוטו כדי לבדוק.' };
  }
  if (base != null && g('gross') != null && Math.abs(pays - gross) > 1)
    C.push([
      'info',
      'הברוטו כולל עוד רכיבים',
      `סכום התשלומים שהזנת הוא ${nf(pays)} ₪, והברוטו בתלוש ${nf(gross)} ₪. כנראה יש בתלוש רכיבים נוספים, כמו שווי או תוספות. שווה לעבור עליהם.`,
    ]);
  // reported vs rebuilt net is shown in the summary box (slipRecBox), with the extra terms
  const rec = slipRecon(gross, [tax, bl, health, pen, hish, od], g('net'));
  const AVG = RATES.avgWage.v,
    pb = base != null ? Math.min(base, AVG) : null;
  if (pen === 0)
    C.push([
      'warn',
      'לא מופיעה הפרשה לפנסיה',
      `אם עבדת פחות מחצי שנה ואין לך קרן פנסיה קודמת, ייתכן שזה עדיין בסדר. אחרת כדאי לברר עם מחלקת השכר. ${L('כל זכות: חובת ביטוח פנסיוני', KZP('חובת ביטוח פנסיוני לעובדים'))}`,
    ]);
  else if (pb) {
    // the employee's part should be the mandatory rate: half a point under it is low, 1.5 points over is a choice
    const r = pen / pb,
      due = rateNum('pensionEmployee'),
      emp = rateNum('pensionEmployerSave') + rateNum('pensionSeverance');
    if (r < due - 0.005)
      C.push([
        'warn',
        'הפרשה לפנסיה נמוכה',
        fillRates(
          `חלק העובד הוא ${(r * 100).toFixed(1)}% משכר הבסיס, פחות מ-{{R:pensionEmployee}}. ייתכן שהיא מחושבת רק על חלק מהשכר, או שהתחילה באמצע החודש. ${L('כל זכות: חובת ביטוח פנסיוני', KZP('חובת ביטוח פנסיוני לעובדים'))}`,
        ),
      ]);
    else if (r <= due + 0.015)
      C.push([
        'ok',
        'חלק העובד בפנסיה בטווח המקובל',
        `חלק העובד הוא כ-${(r * 100).toFixed(1)}% משכר הבסיס. אם השכר המבוטח הוא ${nf(pb)} ₪ ושיעור המעסיק הכולל (תגמולים ופיצויים) הוא ${pct(emp)}, המעסיק מפקיד ${nf(pb * emp)} ₪. בתלוש אין שדה לבסיס המבוטח, אז כדי לבדוק מה הופקד בפועל צריך את הדוח מהקרן.`,
      ]);
    else
      C.push([
        'info',
        'הפרשה לפנסיה גבוהה מהמינימום',
        `חלק העובד הוא ${(r * 100).toFixed(1)}% משכר הבסיס. אולי בחרת להפריש יותר, או שמפרישים גם מרכיבים נוספים. זה טוב לחיסכון שלך.`,
      ]);
  }
  if (SL.adult && (g('bl') != null || g('health') != null)) {
    // an estimate under stated assumptions, never a verdict on the deduction
    const e = blEmployee(gross),
      near = (a, b) => a == null || Math.abs(a - b) <= 1;
    const same = near(g('bl'), e.bl) && near(g('health'), e.health);
    C.push([
      'info',
      same
        ? 'ביטוח לאומי ובריאות: קרוב לחישוב לפי השיעורים'
        : 'ביטוח לאומי ובריאות: שונה מהחישוב לפי השיעורים',
      `אם כל הברוטו (${nf(gross)} ₪) חייב בדמי ביטוח, יש לך מעסיק אחד ואת/ה בגיל 18 עד גיל הפרישה, חלק העובד יוצא בערך ${nf(e.bl)} ₪ ביטוח לאומי ו-${nf(e.health)} ₪ ביטוח בריאות. בתלוש: ${g('bl') != null ? nf(bl) : '?'} ₪ ו-${g('health') != null ? nf(health) : '?'} ₪.${same ? '' : ` פער יכול לנבוע מרכיבים שלא חייבים בדמי ביטוח, מעבודה אצל כמה מעסיקים (אז אפשר לבקש תיאום דמי ביטוח) או מגיל אחר. זה לא אומר שיש טעות, אבל שווה לשאול את מחלקת השכר. ${L('ביטוח לאומי: מתי צריך תיאום דמי ביטוח', SRC.btlTeum)}`}`,
    ]);
  }
  if (SL.adult && base != null) {
    if (hours) {
      const h = base / hours;
      C.push(
        h < RATES.minWageHour.v
          ? [
              'warn',
              'שכר שעתי מתחת למינימום',
              `שכר הבסיס לשעה יוצא ${nf(h)} ₪, ושכר המינימום לשעה הוא ${nf(RATES.minWageHour.v)} ₪. כדאי לבדוק. ${L('כל זכות: שכר מינימום', KZ('שכר מינימום'))}`,
            ]
          : [
              'ok',
              'מעל שכר המינימום',
              `שכר הבסיס לשעה יוצא ${nf(h)} ₪, מעל המינימום של ${nf(RATES.minWageHour.v)} ₪.`,
            ],
      );
    } else if (scope) {
      const full = base / (scope / 100);
      C.push(
        full < RATES.minWage.v
          ? [
              'warn',
              'שכר מתחת למינימום',
              `במשרה מלאה זה היה ${nf(full)} ₪, פחות משכר המינימום (${nf(RATES.minWage.v)} ₪). כדאי לבדוק. ${L('כל זכות: שכר מינימום', KZ('שכר מינימום'))}`,
            ]
          : [
              'ok',
              'מעל שכר המינימום',
              `ביחס להיקף המשרה, השכר מעל המינימום החודשי (${nf(RATES.minWage.v)} ₪).`,
            ],
      );
    }
  }
  if (pts != null) {
    if (pts === 0)
      C.push([
        'warn',
        'אין נקודות זיכוי',
        `בלי נקודות זיכוי משלמים יותר מס. אם זו העבודה העיקרית שלך, מלאו טופס 101. ${L('כל זכות: נקודות זיכוי', KZP('נקודות זיכוי ממס הכנסה'))}`,
      ]);
    else
      C.push([
        'ok',
        `${pts} נקודות זיכוי`,
        `השווי המרבי שלהן הוא ${nf(pts * RATES.creditPoint.v)} ₪ בחודש. הן מפחיתות רק מס שהיה אמור לרדת, לא יותר ממנו: ${tax > 0 ? 'נוכה מס החודש, אז כנראה השווי נוצל במלואו.' : 'לא נוכה מס החודש, אז ייתכן שחלק מהשווי לא נוצל.'} סיימת תואר, נולד ילד או שירתת במילואים? ייתכן שמגיעות לך עוד.`,
      ]);
  }
  if (hish > 0 && base)
    C.push([
      'info',
      'יש לך קרן השתלמות',
      `חלקך כ-${((hish / base) * 100).toFixed(1)}% מהבסיס. אם המעסיק מפריש 7.5%, הוא מוסיף כ-${nf(base * 0.075)} ₪ בחודש.`,
    ]);
  if (tax > 0)
    C.push([
      'info',
      'כמה מס שילמת',
      `מס הכנסה הוא ${((tax / gross) * 100).toFixed(1)}% מהברוטו שלך. עבדת רק חלק מהשנה או בשתי עבודות? בדקו זכאות להחזר מס.`,
    ]);
  const mand = tax + bl + health,
    sav = pen + hish,
    other = Math.max(0, gross - (net ?? 0) - mand - sav);
  return {
    netRep: g('net'),
    recRebuilt: rec.rebuilt,
    baseRep: base,
    penRep: g('pen'),
    gross,
    net: net ?? 0,
    mand,
    sav,
    other,
    C,
    base,
    ot,
    travel,
    op,
    tax,
    bl,
    health,
    pen,
    hish,
    od,
    pts,
  };
}

function slipResults() {
  const R = slipAnalyze(),
    box = $('slipRes');
  if (!box) return;
  if (R.err) {
    box.innerHTML = `<p class="hint warnt">${R.err}</p>`;
    return;
  }
  /** @type {any[][]} */
  const seg = [
    ['נטו לבנק', R.net, 'var(--save)'],
    ['ניכויי חובה', R.mand, 'var(--work)'],
    ['חיסכון שלך', R.sav, 'var(--home)'],
    ['אחר', R.other, 'var(--mute)'],
  ].filter((s) => +s[1] > 0.5);
  const tot = seg.reduce((a, s) => a + s[1], 0) || 1;
  const nOk = R.C.filter((c) => c[0] === 'ok').length,
    nWarn = R.C.filter((c) => c[0] === 'warn' || c[0] === 'bad').length;
  box.innerHTML =
    fillRates(`<div class="slipsum"><span><b class="num ok">${nOk}</b><small>בדיקות בלי הערה</small></span><i aria-hidden="true"></i><span><b class="num wn">${nWarn}</b><small>שווה לבדוק</small></span></div>
  <div class="tbox"><h2>מה מצאנו</h2><ul class="checks">${R.C.map(([k, t, b]) => `<li class="${k}"><i>${IC[k]}</i><div><b>${t}</b><p>${b}</p></div></li>`).join('')}</ul>
   <p class="note-s">בדיקה אוטומטית כללית לפי הכללים של {{VY}}. היא לא מחליפה בדיקה של מחלקת השכר או ייעוץ.</p>
   ${srcLine('minWage', 'minWageHour', 'creditPoint', 'avgWage', 'blLow', 'blEmpLow', 'blEmpFull')}
   <button class="big-btn" id="slipTour" style="margin-top:14px">סיור בתלוש שלי</button></div>
  ${slipRecBox(R)}<div class="tbox"><h2>לאן הלך הברוטו שלך</h2>
   <div class="split" role="img" aria-label="${seg.map((s) => s[0] + ' ' + Math.round((100 * s[1]) / tot) + '%').join(', ')}">${seg.map((s) => `<i style="width:${(100 * s[1]) / tot}%;background:${s[2]}"></i>`).join('')}</div>
   <ul class="legend">${seg.map((s) => `<li><i style="background:${s[2]}"></i>${s[0]}<b>${nf(s[1])} ₪</b><span>${Math.round((100 * s[1]) / tot)}%</span></li>`).join('')}</ul></div>
`);
}

function mineLesson() {
  const R = slipAnalyze();
  if (R.err) return null;
  const tb = (rows) =>
    `<div class="doc mine">${rows
      .filter((r) => r[1])
      .map(
        ([a, b, c]) => `<div class="ln${c ? ' strong' : ''}"><span>${a}</span><span>${nf(b)} ₪</span></div>`,
      )
      .join('')}</div>`;
  const warns = R.C.filter((c) => c[0] === 'warn');
  const steps = [
    C('התלוש שלך', '<p>נעבור על התלוש שלך לפי הסדר. כל מספר כאן הוא מה שהזנת או מה שזיהינו בקובץ.</p>'),
    C(
      'מה הרווחת',
      '<p>אלה התשלומים בתלוש: שכר הבסיס, ומה שנוסף עליו החודש.</p>' +
        tb([
          ['שכר יסוד', R.base],
          ['שעות נוספות', R.ot],
          ['דמי נסיעות', R.travel],
          ['תוספות אחרות', R.op],
          ['סה"כ ברוטו', R.gross, 1],
        ]),
    ),
    C(
      'מה הלך למדינה',
      `<p>ניכויי החובה: ${((R.mand / R.gross) * 100).toFixed(1)}% מהברוטו. בזכותם יש לך ביטוח בריאות וזכאות לקצבאות כמו אבטלה.</p>` +
        tb([
          ['מס הכנסה', R.tax],
          ['ביטוח לאומי', R.bl],
          ['מס בריאות', R.health],
        ]) +
        (R.pts
          ? `<p class="note-s">${R.pts} נקודות זיכוי שוות עד ${nf(R.pts * RATES.creditPoint.v)} ₪ בחודש. הן מורידות רק מס שהיה אמור לרדת, ולא יותר ממנו.</p>`
          : ''),
    ),
    C(
      'מה נשאר שלך לעתיד',
      R.sav
        ? `<p>הסכומים האלה ירדו מהנטו, אבל הם בחיסכון שלך. המעסיק מוסיף עליהם עוד.</p>` +
            tb([
              ['פנסיה, חלק העובד', R.pen],
              ['השתלמות, חלק העובד', R.hish],
            ])
        : '<p>לא הזנת הפרשות לחיסכון. אם אין פנסיה בתלוש, בדקו ממתי היא אמורה להתחיל.</p>',
    ),
    C(
      'נטו',
      `<p>מכל ${nf(R.gross)} ₪ ברוטו נכנסו לבנק <b>${nf(R.net)} ₪</b>, כלומר ${((R.net / R.gross) * 100).toFixed(0)}%.</p><p>${R.other > 0.5 ? `עוד ${nf(R.other)} ₪ ירדו בניכויים אחרים. בדקו שאתם מכירים כל אחד מהם.` : 'כל שקל מוסבר.'}</p>`,
    ),
    C(
      warns.length ? 'מה כדאי לבדוק' : 'נראה טוב',
      warns.length
        ? `<ul class="checks">${warns.map(([k, t, b]) => `<li class="warn"><i>${IC.warn}</i><div><b>${t}</b><p>${b}</p></div></li>`).join('')}</ul>`
        : '<p>לא מצאנו משהו חריג בתלוש. כל הכבוד שבדקת. שווה לחזור על זה כל כמה חודשים.</p>',
    ),
  ];
  return { id: 'mine-0', topic: 'mine', i: 0, name: 'סיור בתלוש שלי', min: 2, steps };
}
