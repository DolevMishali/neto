// Tool: questions to ask before a new job.
/* --- new job questions --- */
const JOBQ = [
  [
    'מה השכר ברוטו, ואיך הוא בנוי: בסיס, שעות נוספות גלובליות, בונוסים?',
    'כך משווים הצעות ויודעים איזה חלק קבוע.',
  ],
  [
    'מאילו רכיבים מפרישים לפנסיה: רק משכר הבסיס או מכל השכר?',
    'לפי ברירת המחדל רק מהבסיס. ההבדל מצטבר לאלפי שקלים בשנה.',
  ],
  ['ממתי מתחילות ההפרשות לפנסיה? (ספרו אם יש לכם קרן פעילה)', 'עם קרן קיימת, ההפרשות מתחילות מהיום הראשון.'],
  ['יש קרן השתלמות? באילו אחוזים וממתי?', 'היא לא חובה בחוק, אבל אפשר לבקש אותה.'],
  ['איך מדווחים שעות, ואיך משולמות שעות נוספות?', 'לפי שעון (125% ואז 150%) או סכום גלובלי קבוע.'],
  ['כמה ימי חופשה ומחלה מקבלים? יש ימי בחירה?', 'החוק קובע רק את המינימום.'],
  ['איך עובד החזר הנסיעות? יש חניה, הסעה או רכב?', 'רכב צמוד מוסיף "שווי" שממוסה בתלוש.'],
  ['מה תקופת הניסיון ומה ההודעה המוקדמת?', 'כדאי לדעת לפני שמתחייבים.'],
  ['מתי משולמת המשכורת ואיך מקבלים תלוש?', 'המשכורת צריכה להגיע עד ה-9 בחודש העוקב.'],
  ['אילו הטבות יש: ארוחות, ביטוח בריאות, אופציות? מה מהן ממוסה?', 'חלק מההטבות נחשבות הכנסה ומעלות את המס.'],
];
let JQ = {};
try {
  JQ = JSON.parse(localStorage.getItem('neto-jobq') || '{}');
} catch (e) {}
function jobqPage() {
  const n = JOBQ.filter((_, i) => JQ[i]).length;
  app.innerHTML = `${backBtn('', 'בית')}
  <div class="band" style="--c:var(--home)"><h1>שאלות לפני עבודה חדשה</h1><p>סמנו מה כבר שאלתם. ${n} מתוך ${JOBQ.length} סומנו.</p></div>
  <ul class="qlist">${JOBQ.map(([q, w], i) => `<li><label><input type="checkbox" data-jq="${i}" ${JQ[i] ? 'checked' : ''}><span><b>${q}</b><small>${w}</small></span></label></li>`).join('')}</ul>
  <div class="row2"><button class="big-btn" id="jqCopy">העתקת הרשימה</button></div>
  <p class="hint" id="jqMsg" aria-live="polite"></p>
  <div class="kz"><h3>ללמוד את זה לעומק</h3><a href="#topic-newjob">שיעור: לפני עבודה חדשה ←</a><a href="${KZP('חובת ביטוח פנסיוני לעובדים')}" target="_blank" rel="noopener">כל זכות: חובת ביטוח פנסיוני ←</a></div>`;
}
app.addEventListener('change', (e) => {
  const c = e.target.closest('[data-jq]');
  if (!c) return;
  JQ[c.dataset.jq] = c.checked;
  try {
    localStorage.setItem('neto-jobq', JSON.stringify(JQ));
  } catch (_) {}
  const p = app.querySelector('.band p');
  if (p)
    p.textContent = `סמנו מה כבר שאלתם. ${JOBQ.filter((_, i) => JQ[i]).length} מתוך ${JOBQ.length} סומנו.`;
});
