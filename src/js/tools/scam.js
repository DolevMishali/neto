// Tool: suspicious message check. The rules are in lib/scam.js. The pasted text is never saved or
// sent: it lives only in the text box and is gone when the page is left.
const SCAM_TXT = {
  link: 'יש בהודעה קישור',
  short: 'קישור מקוצר, שמסתיר לאן הוא מוביל',
  urgent: 'לחץ של זמן: "ייחסם", "מיידי", "תוך כמה שעות"',
  personal: 'בקשה להזין או לשלוח פרטים אישיים, סיסמה, קוד או פרטי כרטיס',
  lure: 'הבטחה לכסף, להחזר או לפרס שמחכים לך',
  pension: 'הצעה למשוך או לשחרר כספי פנסיה או גמל',
  pay: 'דרישה לשלם חוב, קנס או דמי משלוח',
  gov: 'שם של גוף רשמי, עם קישור לאתר שאינו gov.il',
};
function scamPage() {
  app.innerHTML = `${backBtn('tools', 'כלים')}<div class="ph" style="padding-top:8px"><div><h1>בדיקת הודעה חשודה</h1><p>מדביקים הודעה (SMS, וואטסאפ או מייל) ורואים סימני אזהרה</p></div></div>
 <div class="priv"><i>${IC.lock}</i><p><b>ההודעה לא נשמרת ולא נשלחת.</b> הבדיקה רצה במכשיר שלך, והטקסט נמחק כשיוצאים מהדף.</p></div>
 <label class="fld wide"><span class="flab">ההודעה</span><textarea id="scText" rows="5"></textarea></label>
 <div id="scRes" aria-live="polite"></div>
 <section class="tbox"><h2>מה עושים, בכל הודעה</h2><ul class="steps">
  <li>לא לוחצים על קישור שהגיע בהודעה. נכנסים לאתר הרשמי בהקלדה ישירה, או מתקשרים למספר שמופיע באתר הרשמי.</li>
  <li>גופים רשמיים לא מבקשים בהודעה סיסמה, קוד אימות או פרטי כרטיס.</li>
  <li>אתרי משרדי הממשלה בישראל נגמרים ב-gov.il.</li>
  <li>כבר מסרתם פרטים? מתקשרים מיד לבנק או לחברת האשראי.</li>
 </ul></section>
 <a class="rowlink" href="#topic-scams"><span>שיעור: הונאות</span>${CHEV}</a>
 <p class="disc">בדיקה אוטומטית לפי סימנים מוכרים. היא לא יכולה לזהות כל הונאה.</p>`;
}
function scRes() {
  const el = $('scRes'),
    t = ($('scText') || {}).value || '';
  if (!el) return;
  if (!t.trim()) {
    el.innerHTML = '';
    return;
  }
  const r = scamCheck(t),
    n = r.signs.filter((x) => x !== 'link').length;
  const head =
    r.level === 'bad'
      ? `<div class="scsum"><span class="num" aria-hidden="true">${n}</span><p><b>${n === 1 ? 'נמצא סימן אזהרה אחד' : `נמצאו ${n} סימני אזהרה`}. כנראה הונאה.</b><span>לא לוחצים על הקישור ולא משיבים.</span></p></div>`
      : flag('warn', `<b>לא מצאנו סימני אזהרה מוכרים.</b> זה לא אומר שההודעה בטוחה.`);
  el.innerHTML = `${head}
 ${r.signs.length ? `<ol class="scl">${(n ? r.signs.filter((x) => x !== 'link') : r.signs).map((x) => `<li>${SCAM_TXT[x]}</li>`).join('')}</ol>` : ''}
 ${r.links.length ? `<p class="lbl">הקישורים בהודעה (לא ללחוץ): <span dir="ltr">${r.links.map(esc).join(', ')}</span></p>` : ''}`;
}
let scT = 0;
app.addEventListener('input', (e) => {
  if (e.target.id !== 'scText') return;
  clearTimeout(scT);
  scT = setTimeout(scRes, 250);
});
