// Page: tools list.
/* ===== tools ===== */
const TOOLS = () => [
  ['refund', 'מגיע לי החזר מס?', '6 שאלות, 2 דקות', 'var(--save)', 1],
  ['mortgage', 'מחשבון משכנתא', 'כמה אפשר, ומה ההחזר', 'var(--home)', 1],
  ['budget', 'תקציב חודשי', 'הכנסות מול הוצאות', 'var(--daily)', 1],
  ['rights', 'מה מגיע לי?', 'זכויות לפי מה שקרה לך', 'var(--rights)', 1],
  ['retire', 'מחשבון פרישה', 'מתי לצאת, וכמה תקבל', 'var(--work)', 0],
  ['invest', 'במה לחסוך?', 'סכום, זמן, ומה מתאים', 'var(--save)', 0],
  ['compound', 'ריבית דריבית', 'סליידרים וגרף לפי שנים', 'var(--save)', 1],
  ['tax', 'מדרגות מס הכנסה', 'כמה מס על כל שקל', 'var(--work)', 1],
  ['scam', 'בדיקת הודעה חשודה', 'מדביקים SMS ורואים סימני אזהרה', 'var(--daily)', 1],
];
function toolsPage() {
  const mn = Object.keys(S.miss || {}).length;
  app.innerHTML = `<div class="ph"><div><h1>כלים</h1><p>המספרים שלך, בלי ז'רגון</p></div></div>
 <a class="feat" href="#tool-money"><span class="fi">${SV(TI.refund, 2.2)}</span><span style="flex:1"><b>הכסף שלי על השולחן</b><span>שתי דקות של כן ולא, ורשימה של מה שווה לבדוק</span></span>${CHEV}</a>
 <a class="feat" href="#tool-slip"><span class="fi">${SV(TI.slip, 2.2)}</span><span style="flex:1"><b>בדיקת התלוש שלי</b><span>מעלים או מקלידים, ועוברים ביחד</span></span>${CHEV}</a>
 <div class="tgrid">${TOOLS()
   .map(
     ([id, t, s, c, nw]) =>
       `<a class="tcard" style="--c:${c}" href="#tool-${id}"><span class="ic">${SV(TI[id])}</span>${nw ? '<span class="badge">חדש</span>' : ''}<b>${t}</b><span class="s">${s}</span></a>`,
   )
   .join('')}</div>
 <a class="rowlink" href="#tool-gloss"><span>מילון מושגים · ${GL.length} מונחים</span>${CHEV}</a>
 <a class="rowlink" href="#tool-jobq"><span>10 שאלות לפני עבודה חדשה</span>${CHEV}</a>
 ${mn ? `<button class="rowlink" data-review="1"><span>חזרה על טעויות · ${mn} שאלות</span>${CHEV}</button>` : ''}`;
}
