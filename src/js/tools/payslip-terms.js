// Tool: payslip check, part 2. "I have more terms" (split pay with global overtime, the pension
// base, extra payslip lines) and the result summary: reported vs rebuilt net, what explains the
// gap, what is still missing, and a question for payroll the user can edit and copy.
// Everything stays in memory (SL.x) and is gone when the page closes. Rules: lib/ledger.js.
const XKIND = [
  ['pay', 'תשלום'],
  ['benefit', 'שווי (זקיפה), לא כסף'],
  ['ded', 'ניכוי'],
  ['info', 'מידע בלבד'],
  ['unclear', 'לא ברור'],
];
const XIN = [
  ['1', 'כן, כלול בברוטו'],
  ['0', 'לא כלול בברוטו'],
  ['', 'לא יודע/ת'],
];
const XINC = [
  ['1', 'כולל אותן'],
  ['0', 'בנוסף להן'],
  ['', 'לא יודע/ת'],
];
const slx = () => (SL.x = SL.x || { agreed: '', global: '', inc: '', insured: '', penRate: '', lines: [] });

function slipTermsHTML() {
  const x = slx(),
    f = (k, label, help) =>
      `<label class="fld"><span>${label}</span><input inputmode="decimal" autocomplete="off" data-x="${k}" value="${esc(x[k])}">${help ? `<small>${help}</small>` : ''}</label>`;
  return `<details class="more slipx" id="slipX"${SL.xOpen ? ' open' : ''}><summary>יש לי תנאים נוספים</summary>
  <p class="hint">לא חובה. אפשר לדלג על כל שאלה, והבדיקה תגיד מה חסר.</p>
  <h3>שכר מפוצל או שעות נוספות גלובליות</h3>
  <div class="fgrid">${f('agreed', 'השכר שסוכם איתי בחודש')}${f('global', 'שעות נוספות גלובליות בחודש')}</div>
  <p class="lbl" id="slipIncL">הסכום שסוכם כולל את השעות הנוספות הגלובליות?</p>
  <div class="ichips" role="radiogroup" aria-labelledby="slipIncL">${XINC.map(([v, t]) => `<button class="ichip" role="radio" aria-checked="${x.inc === v}" data-xinc="${v}">${t}</button>`).join('')}</div>
  <p class="hint">איפה מוצאים: בחוזה או במכתב ההעסקה, בסעיף השכר.</p>
  <h3>פנסיה</h3>
  <div class="fgrid">${f('insured', 'השכר המבוטח החודש', 'בדוח מהקרן. לא יודעים? השאירו ריק.')}${f('penRate', 'שיעור העובד שסוכם (%)')}</div>
  <h3>שורות נוספות בתלוש</h3>
  <p class="hint">שורה שלא מצאת לה מקום למעלה, כמו החזר הוצאות, ועד עובדים או שווי ארוחות. אם לא ברור מה היא, סמנו "לא ברור".</p>
  <div id="slipXL">${x.lines.map(xRow).join('')}</div>
  <button class="linkbtn" data-xadd="1">הוספת שורה</button>
 </details>`;
}

function xRow(l, i) {
  const sel = (k, opts, v) =>
    `<select data-xk="${k}">${opts.map(([o, t]) => `<option value="${o}"${v === o ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  return `<fieldset class="xrow" data-xl="${i}"><legend class="sr">שורה ${i + 1}</legend>
  <label class="fld"><span>שם השורה בתלוש</span><input autocomplete="off" data-xk="label" value="${esc(l.label)}"></label>
  <label class="fld"><span>סכום</span><input inputmode="decimal" autocomplete="off" data-xk="amount" value="${esc(l.amount)}"></label>
  <label class="fld"><span>סוג</span>${sel('kind', XKIND, l.kind)}</label>
  ${l.kind === 'pay' || l.kind === 'benefit' ? `<label class="fld"><span>הסכום כלול בסה"כ ברוטו?</span>${sel('inGross', XIN, l.inGross)}</label>` : ''}
  <button class="linkbtn" data-xdel="${i}" aria-label="מחיקת שורה ${i + 1}">מחיקת השורה</button></fieldset>`;
}

function slipXRead() {
  const x = slx();
  app.querySelectorAll('[data-x]').forEach((i) => (x[i.dataset.x] = i.value.trim()));
  app.querySelectorAll('[data-xl]').forEach((r) => {
    const l = x.lines[+r.dataset.xl];
    if (l) r.querySelectorAll('[data-xk]').forEach((i) => (l[i.dataset.xk] = i.value));
  });
}
function xDraw(focusSel) {
  const el = $('slipXL');
  if (!el) return;
  el.innerHTML = slx().lines.map(xRow).join('');
  const f = focusSel && el.querySelector(focusSel);
  if (f) f.focus();
}

// the extra terms, as numbers and checks (null = not entered)
function slipTerms(R) {
  const x = slx(),
    tri = (v) => (v === '1' ? true : v === '0' ? false : null),
    lines = x.lines
      .filter((l) => l.label.trim() || String(l.amount).trim())
      .map((l) => ({
        label: l.label.trim() || 'שורה בלי שם',
        amount: num(l.amount),
        kind: l.kind,
        inGross: tri(l.inGross),
      })),
    agreed = num(x.agreed),
    global = num(x.global),
    insured = num(x.insured),
    pr = num(x.penRate);
  return {
    lines,
    reb: slipRebuild(R.recRebuilt, lines),
    agreed,
    global,
    inc: tri(x.inc),
    gc: agreed != null || global != null ? globalCheck(agreed, global, tri(x.inc), R.baseRep, R.ot) : null,
    insured,
    pr,
    pc: insured != null || pr != null ? penCheck(R.penRep, insured, pr == null ? null : pr / 100) : null,
  };
}

const signed = (d) => (d > 0 ? '+' : '−') + nf(Math.abs(d)) + ' ₪';
const triBox = (h, rows, why) =>
  `<div class="tri"><h3>${h}</h3><dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>${why ? `<button class="linkbtn" data-why="${why}">למה זה קורה?</button>` : ''}</div>`;

function slipRecBox(R) {
  const T = slipTerms(R),
    rep = R.netRep,
    reb = T.reb.net,
    diff = rep != null && reb != null ? ledgerSum([rep, -reb]) : null;
  const say =
    rep == null
      ? 'הזינו את "נטו לתשלום" מהתלוש כדי לבדוק אם הוא מוסבר.'
      : reb == null
        ? 'יש שורות שעוד לא ברור איך הן משפיעות, אז אי אפשר לשחזר את הנטו עד הסוף.'
        : diff === 0
          ? 'הנטו בתלוש שווה לסכום השורות. זו בדיקה של החשבון בלבד: היא לא מאשרת שכל ניכוי חושב נכון.'
          : diff > 0
            ? `לבנק נכנסו ${nf(diff)} ₪ יותר ממה שהשורות מסבירות. ייתכן שיש תשלום שלא הוזן, כמו החזר הוצאות.`
            : `לבנק נכנסו ${nf(-diff)} ₪ פחות ממה שהשורות מסבירות. ייתכן שיש ניכוי שלא הוזן, כמו ועד עובדים, ארוחות או מקדמה.`;
  // what explains the gap: extra lines that change the money reaching the bank
  const explain = T.lines
    .map((l, i) => [l, T.reb.eff[i]])
    .filter(([, e]) => e)
    .map(([l, e]) => `${esc(l.label)}: ${signed(e)} לבנק`);
  const missing = [
    rep == null ? 'נטו לתשלום מהתלוש' : '',
    ...T.reb.blockers.map((l) =>
      l.amount == null
        ? `הסכום של "${esc(l.label)}"`
        : l.kind === 'unclear'
          ? `מה זו השורה "${esc(l.label)}"`
          : `האם "${esc(l.label)}" כלולה בסה"כ ברוטו`,
    ),
    T.gc && T.gc.state === 'unknown' ? 'האם השכר שסוכם כולל את השעות הנוספות הגלובליות' : '',
    T.gc && T.gc.state === 'missing'
      ? T.gc.need === 'base'
        ? 'שכר הבסיס מהתלוש'
        : 'השכר שסוכם והסכום הגלובלי'
      : '',
    T.pc && T.pc.state === 'missing' ? 'השכר המבוטח לפנסיה, מהדוח של הקרן' : '',
  ].filter(Boolean);
  // questions for payroll, written here and editable; nothing is sent
  const asks = [
    diff
      ? `בתלוש של החודש נכנסו לבנק ${nf(rep)} ₪, ולפי השורות בתלוש ציפיתי ל-${nf(reb)} ₪. תוכלו לפרט מה גרם להפרש של ${nf(Math.abs(diff))} ₪?`
      : '',
    ...T.reb.blockers
      .filter((l) => l.kind === 'unclear' && l.amount != null)
      .map((l) => `מה זו השורה "${l.label}" בסך ${nf(l.amount)} ₪, ואיך היא משפיעה על הנטו?`),
    T.gc && T.gc.state === 'difference'
      ? `בתלוש נרשמו ${nf(R.baseRep)} ₪ בסיס ו-${nf(R.ot)} ₪ שעות נוספות. סוכם איתי על ${nf(T.agreed)} ₪ ${T.inc ? 'כולל' : 'ועוד'} ${nf(T.global)} ₪ שעות נוספות גלובליות. תוכלו לפרט איך מחושב הסכום?`
      : '',
    T.gc && T.gc.state === 'unknown'
      ? `האם ${nf(T.agreed)} ₪ שסוכמו איתי כוללים את השעות הנוספות הגלובליות?`
      : '',
    T.pc && T.pc.state !== 'matched' && T.pc.state !== 'rate'
      ? 'תוכלו לפרט מהו השכר המבוטח לפנסיה החודש ואילו רכיבים נכללו בו?'
      : '',
  ].filter(Boolean);
  const ul = (xs) => `<ul class="rlist">${xs.map((x) => `<li>${x}</li>`).join('')}</ul>`;
  const tris = [];
  if (T.gc && !(T.gc.state === 'missing' && T.gc.need === 'agreed'))
    tris.push(
      triBox(
        'שכר מפוצל',
        [
          [
            'מה כתוב בתלוש',
            R.baseRep != null ? `בסיס ${nf(R.baseRep)} ₪, שעות נוספות ${nf(R.ot)} ₪` : 'לא הוזן שכר בסיס',
          ],
          [
            'מה סוכם איתי',
            `${nf(T.agreed)} ₪, ${T.inc == null ? 'לא ידוע אם כולל' : T.inc ? 'כולל' : 'ועוד'} ${nf(T.global)} ₪ גלובליות`,
          ],
          [
            'מה אפשר לבדוק',
            T.gc.state === 'unknown'
              ? 'כדי לבדוק צריך לדעת אם הסכום כולל את הגלובליות.'
              : T.gc.state === 'missing'
                ? 'הזינו את שכר הבסיס מהתלוש.'
                : T.gc.state === 'matched'
                  ? `לפי מה שסוכם: בסיס ${nf(T.gc.exp.base)} ₪, ובסך הכול ${nf(T.gc.exp.cash)} ₪ בכסף. התלוש מתאים.`
                  : T.gc.delta > 0
                    ? `בתלוש ${nf(T.gc.delta)} ₪ יותר ממה שסוכם. ${T.inc ? 'אם הגלובליות כלולה בסכום, ייתכן שהיא נספרה פעמיים. ' : ''}אולי יש תוספת שלא ידועה לך. שווה לברר.`
                    : `בתלוש ${nf(-T.gc.delta)} ₪ פחות ממה שסוכם. שווה לברר.`,
          ],
        ],
        'wage-0',
      ),
    );
  if (T.pc)
    tris.push(
      triBox(
        'פנסיה',
        [
          ['מה כתוב בתלוש', R.penRep != null ? `חלק העובד: ${nf(R.penRep)} ₪` : 'לא הוזן חלק העובד'],
          [
            'מה סוכם איתי',
            [T.insured != null ? `שכר מבוטח ${nf(T.insured)} ₪` : '', T.pr != null ? `${T.pr}% לעובד` : '']
              .filter(Boolean)
              .join(', '),
          ],
          [
            'מה אפשר לבדוק',
            T.pc.state === 'missing'
              ? 'בלי השכר המבוטח וחלק העובד אי אפשר לחשב את השיעור. השכר המבוטח מופיע בדוח מהקרן.'
              : T.pc.state === 'rate'
                ? `חלק העובד הוא ${+(T.pc.rate * 100).toFixed(2)}% מהשכר המבוטח.`
                : T.pc.state === 'matched'
                  ? `${T.pr}% מ-${nf(T.insured)} ₪ הם ${nf(T.pc.exp)} ₪, כמו בתלוש.`
                  : `${T.pr}% מ-${nf(T.insured)} ₪ הם ${nf(T.pc.exp)} ₪. בתלוש ${nf(Math.abs(T.pc.delta))} ₪ ${T.pc.delta < 0 ? 'פחות' : 'יותר'}. שווה לברר מה נכלל בבסיס.`,
          ],
        ],
        'pension-3',
      ),
    );
  return `<div class="tbox recbox"><h2>האם הנטו מוסבר?</h2>
  <div class="kpis"><div><b>${rep != null ? nf(rep) + ' ₪' : 'לא הוזן'}</b><span>נטו בתלוש</span></div><div><b>${reb != null ? nf(reb) + ' ₪' : 'לא ידוע'}</b><span>נטו משוחזר מהשורות</span></div><div><b>${diff == null ? '—' : diff === 0 ? '0 ₪' : signed(diff)}</b><span>הפער (בתלוש פחות משוחזר)</span></div></div>
  <p>${say}</p>
  ${explain.length ? `<h3>מה מסביר את הפער</h3>${ul(explain)}` : ''}
  ${missing.length ? `<h3>מה חסר לבדיקה</h3>${ul(missing)}` : ''}
  ${tris.join('')}
  ${T.lines.some((l) => l.kind === 'benefit') ? `<button class="linkbtn" data-why="payslip-3">למה שווי של הטבה מוריד את הנטו?</button>` : ''}
  ${
    asks.length
      ? `<h3><label for="slipAsk">מה כדאי לשאול את מחלקת השכר</label></h3>
  <textarea id="slipAsk" class="asktxt" rows="5">${esc(asks.join('\n'))}</textarea>
  <p class="note-s">הנוסח נוצר במכשיר ולא נשלח לשום מקום. אפשר לערוך אותו לפני ששולחים.</p>
  <button class="smallbtn" data-askcopy="1">העתקה</button>`
      : ''
  }</div>`;
}

app.addEventListener('click', (e) => {
  const t = e.target;
  const inc = t.closest('[data-xinc]');
  if (inc) {
    slipXRead();
    slx().inc = inc.dataset.xinc;
    app.querySelectorAll('[data-xinc]').forEach((b) => b.setAttribute('aria-checked', b === inc));
    return;
  }
  if (t.closest('[data-xadd]')) {
    slipXRead();
    const x = slx();
    x.lines.push({ label: '', amount: '', kind: 'unclear', inGross: '' });
    xDraw(`[data-xl="${x.lines.length - 1}"] [data-xk="label"]`);
    return;
  }
  const del = t.closest('[data-xdel]');
  if (del) {
    slipXRead();
    slx().lines.splice(+del.dataset.xdel, 1);
    xDraw();
    app.querySelector('[data-xadd]')?.focus();
    return;
  }
  const why = t.closest('[data-why]');
  if (why) {
    slipRead();
    openLesson(why.dataset.why, null, true);
    return;
  }
  if (t.closest('[data-askcopy]')) {
    const a = $('slipAsk');
    navigator.clipboard?.writeText(a ? a.value : '').then(
      () => toast('הנוסח הועתק'),
      () => toast('לא הצלחנו להעתיק. אפשר לסמן את הטקסט ידנית.'),
    );
    return;
  }
  if (t.id === 'slipClear') {
    SL.v = {};
    SL.x = null;
    SL.ran = false;
    SL.msg = '';
    SL.prev = '';
    SL.rows = null;
    SL.dq = '';
    slipPage();
    toast('כל מה שהוזן נמחק מהדף');
    focusBack(null);
  }
});
app.addEventListener('change', (e) => {
  if (e.target.dataset && e.target.dataset.xk === 'kind') {
    const i = e.target.closest('[data-xl]').dataset.xl;
    slipXRead();
    xDraw(`[data-xl="${i}"] [data-xk="kind"]`);
  }
});
app.addEventListener(
  'toggle',
  (e) => {
    if (e.target.id === 'slipX') SL.xOpen = e.target.open;
  },
  true,
);
