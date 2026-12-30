// Page: tools list.
/* ===== tools ===== */
const TOOLS = () => [
  ['refund', 'מגיע לי החזר מס?', '6 שאלות, 2 דקות', 'var(--save)', 1],
  ['mortgage', 'מחשבון משכנתא', 'כמה אפשר, ומה ההחזר', 'var(--home)', 1],
  ['budget', 'תקציב חודשי', 'הכנסות מול הוצאות', 'var(--daily)', 1],
  ['rights', 'מה מגיע לי?', 'זכויות לפי מה שקרה לך', 'var(--rights)', 1],
  ['retire', 'מחשבון פרישה', 'כמה תקבל בכל גיל פרישה', 'var(--work)', 0],
  ['invest', 'במה לחסוך?', 'השוואה לימודית לפי טווח זמן', 'var(--save)', 0],
  ['compound', 'ריבית דריבית', 'סליידרים וגרף לפי שנים', 'var(--save)', 1],
  ['tax', 'מדרגות מס הכנסה', 'כמה מס על כל שקל', 'var(--work)', 1],
  ['scam', 'בדיקת הודעה חשודה', 'מדביקים SMS ורואים סימני אזהרה', 'var(--daily)', 1],
];
// the tools list in groups; each row: colour dot, name, short note
/** @type {any[][]} */
const TGROUPS = [
  ['מס והחזרים', ['refund', 'tax']],
  ['חיסכון, בית ופרישה', ['invest', 'compound', 'mortgage', 'retire', 'budget']],
  ['הגנה וזכויות', ['scam', 'rights']],
];
function toolsPage() {
  const mn = Object.keys(S.miss || {}).length,
    T = Object.fromEntries(TOOLS().map((x) => [x[0], x]));
  const tile = (href, cat, k, t, s) =>
    `<a class="note tilen" href="${href}" style="--n:${noteOf(cat).n}"><span class="nk"><span>${k}</span></span><b class="ntt">${t}</b><span class="ns">${s}</span></a>`;
  app.innerHTML = `<div class="ph"><div><h1>כלים</h1><p>${accSaves() ? `המספרים שלך, בלי ז'רגון.` : `המספרים שלך, בלי ז'רגון. הכול נשאר בטלפון.`}</p></div></div>
 <div class="tiles">${tile('#tool-money', 'save', '2 דקות', 'הכסף שלי על השולחן', 'כן ולא, ומה שווה לבדוק')}${tile('#tool-slip', 'work', 'מעלים או מקלידים', 'בדיקת התלוש שלי', 'עוברים ביחד שורה שורה')}</div>
 ${TGROUPS.map(
   ([g, ids]) =>
     `<h2 class="lbl">${g}</h2><div class="lines">${ids
       .map((id) => {
         const [, t, s, c] = T[id];
         return `<a class="trow" href="#tool-${id}"><i style="background:${c}" aria-hidden="true"></i><b>${t}</b><small>${s}</small></a>`;
       })
       .join('')}</div>`,
 ).join('')}
 <h2 class="lbl">עוד</h2><div class="lines">
 <a class="trow" href="#tool-rguide"><i style="background:var(--work)" aria-hidden="true"></i><b>מעקב החזר מס לפי שנה</b><small>מה לאסוף ומה כבר הגשתם</small></a>
 <a class="trow" href="#tool-gloss"><i style="background:var(--rights)" aria-hidden="true"></i><b>מילון מושגים</b><small>${GL.length} מונחים</small></a>
 <a class="trow" href="#tool-jobq"><i style="background:var(--home)" aria-hidden="true"></i><b>10 שאלות לפני עבודה חדשה</b><small>לשאול לפני שחותמים</small></a>
 ${mn ? `<button class="trow" data-review="1"><i style="background:var(--xp)" aria-hidden="true"></i><b>חזרה על טעויות</b><small>${mn} שאלות</small></button>` : ''}
 </div>`;
}
