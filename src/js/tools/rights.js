// Tool: what am I entitled to.
/* ===== what am I entitled to ===== */
/** @type {any[][]} */
const EVTS = [
  [
    'army',
    'השתחררתי מצה"ל',
    [
      ['מענק שחרור ופיקדון', 'מענק שחרור לחיילים משוחררים'],
      ['נקודות זיכוי לחייל משוחרר', 'נקודות זיכוי לחיילים משוחררים'],
      ['דמי אבטלה לחיילים משוחררים', 'דמי אבטלה לחיילים משוחררים'],
    ],
  ],
  [
    'job',
    'התחלתי לעבוד',
    [
      ['טופס 101 ונקודות זיכוי', 'טופס 101'],
      ['ביטוח פנסיוני חובה', 'ביטוח פנסיוני חובה לעובדים'],
      ['דמי הבראה והחזר נסיעות', 'דמי הבראה'],
    ],
    'newjob',
  ],
  [
    'study',
    'התחלתי ללמוד או סיימתי תואר',
    [
      ['נקודות זיכוי לבעלי תואר', 'נקודות זיכוי לבעלי תואר אקדמי'],
      ['מלגות לסטודנטים', 'מלגות לסטודנטים'],
    ],
  ],
  [
    'baby',
    'נולד לי ילד',
    [
      ['מענק לידה', 'מענק לידה'],
      ['דמי לידה', 'דמי לידה'],
      ['קצבת ילדים', 'קצבת ילדים'],
      ['נקודות זיכוי להורים', 'נקודות זיכוי להורים לילדים'],
    ],
    'lifeev',
  ],
  [
    'fired',
    'פוטרתי',
    [
      ['פיצויי פיטורים', 'פיצויי פיטורים'],
      ['זכות לשימוע', 'שימוע לפני פיטורים'],
      ['דמי אבטלה', 'דמי אבטלה'],
    ],
    'leaving',
  ],
  [
    'rent',
    'אני שוכר/ת דירה',
    [
      ['הגבלת סכום הבטוחה', 'הגבלת סכום הבטוחה בשכירות'],
      ['תיקונים בדירה', 'תיקון ליקויים בדירה שכורה'],
      ['סיוע בשכר דירה', 'סיוע בשכר דירה'],
    ],
    'guar',
  ],
  [
    'reserve',
    'שירתתי במילואים',
    [
      ['תגמול מילואים', 'תגמול מילואים'],
      ['נקודות זיכוי ללוחמי מילואים', 'נקודות זיכוי ללוחמי מילואים'],
      ['הגנה מפיטורים', 'איסור פיטורים בגלל שירות מילואים'],
    ],
    'lifeev',
  ],
  [
    'retire',
    'הגעתי לגיל פרישה',
    [
      ['קצבת אזרח ותיק', 'קצבת אזרח ותיק'],
      ['קיבוע זכויות ופטור ממס', 'קיבוע זכויות'],
      ['הנחה בארנונה לאזרחים ותיקים', 'הנחה בארנונה לאזרחים ותיקים'],
    ],
    'pension',
  ],
];
// chosen life events, kept in S.ev so they survive a reload (unknown ids are dropped)
const evState = () => (S.ev = Array.isArray(S.ev) ? S.ev.filter((k) => EVTS.some((x) => x[0] === k)) : []);
function rightsPage() {
  app.innerHTML = `${backBtn('tools', 'כלים')}<div class="ph" style="padding-top:8px"><div><h1>מה מגיע לי?</h1><p>בחרו מה קרה לך, ונראה לאילו זכויות כדאי לבדוק זכאות</p></div></div>
 <div class="evts">${EVTS.map(([k, t]) => `<button class="ichip" aria-pressed="${evState().includes(k)}" data-ev="${k}">${t}</button>`).join('')}</div>
 <div id="evRes" aria-live="polite"></div>`;
  evRes();
}
function evRes() {
  const el = $('evRes');
  if (!el) return;
  const EV = evState();
  if (!EV.length) {
    el.innerHTML = `<p class="hint">אפשר לבחור כמה מצבים.</p>`;
    return;
  }
  el.innerHTML =
    EVTS.filter((x) => EV.includes(x[0]))
      .map(
        ([k, t, L, tp]) =>
          `<div class="rgrp"><h3>${t}</h3>${L.map(([n, q]) => `<a href="${KZ(q)}" target="_blank" rel="noopener"><span>${n}</span><small>כל זכות ${FW}</small></a>`).join('')}${tp && TOPICS[tp] ? `<a href="#topic-${tp}"><span>שיעור: ${TOPICS[tp].name}</span><small>${FW}</small></a>` : ''}</div>`,
      )
      .join('') + `<p class="disc">הזכאות תלויה בתנאים. בכל קישור יש פירוט מלא באתר כל זכות.</p>`;
}
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ev]');
  if (!b) return;
  const k = b.dataset.ev;
  const ev = evState();
  S.ev = ev.includes(k) ? ev.filter((x) => x !== k) : [...ev, k];
  b.setAttribute('aria-pressed', S.ev.includes(k));
  save();
  evRes();
});
