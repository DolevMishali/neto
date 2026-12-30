// Backup and restore: move progress to another device with no account, as a file or pasted text.
// The backup is the stored state S wrapped as {app, v, date, data}; restore runs it through sanitize().
function backupText() {
  return JSON.stringify({ app: 'neto', v: SCHEMA, date: day(), data: S, ...(UID && { sync: accBackup() }) });
}
const isBackup = (b) => isObj(b) && b.app === 'neto' && isObj(b.data);
const readBackup = (text) => {
  try {
    return JSON.parse(String(text).trim());
  } catch (e) {
    return null;
  }
};
// replace S with a backup; false (and nothing changed) when the text is not a Neto backup
function restoreBackup(text) {
  const b = readBackup(text);
  if (!isBackup(b)) return false;
  S = Object.assign(JSON.parse(DEFAULTS), sanitize(b.data).out);
  save(true);
  return true;
}
// with an account: only what is proven safe, and otherwise why not
const BK_WHY = () => ({
  old: 'בקובץ אין מידע על החשבון, ולכן אי אפשר לדעת אם ההתקדמות שבו כבר נספרה.',
  bad: 'המידע על החשבון בקובץ פגום או לא מתאים למה ששמור בחשבון.',
  other: 'הגיבוי שייך לחשבון אחר.',
  off: 'אי אפשר לבדוק עכשיו מה שמור בחשבון. נסו שוב כשיש חיבור.',
  work: 'במכשיר הזה יש התקדמות שלא נשלחה או תשובות אחרות, והשחזור היה מחליף אותן.',
  unsure: 'בקובץ יש התקדמות שלא ידוע אם כבר נספרה בחשבון. היא לא תישלח ולא תוצג כאן. שמרו את הקובץ.',
});
async function restoreAccount(text) {
  const b = readBackup(text),
    why = isBackup(b) ? await accRestore(b) : 'none';
  if (why === 'none') return toast('זה לא נראה כמו גיבוי של נטו. שום דבר לא השתנה.');
  if (why)
    return sheet({ title: 'הגיבוי לא שוחזר', body: `<p>${BK_WHY()[why]}</p><p>שום דבר לא השתנה.</p>` });
  route();
  toast('ההתקדמות שבקובץ כבר שמורה בחשבון. הוחזר רק מה שנשמר במכשיר בלבד.');
}
const backupHTML = () =>
  `<h2 class="bkh">גיבוי והעברה למכשיר אחר</h2>
 <p class="hint">הגיבוי כולל את ההתקדמות, ההגדרות והתשובות שסימנת בכלים. הוא נשאר אצלך ולא נשלח לשום מקום.</p>
 <button class="rowlink" data-backup="1"><span>שמירת גיבוי</span>${CHEV}</button>
 <button class="rowlink" data-restore="1"><span>שחזור מגיבוי</span>${CHEV}</button>`;

app.addEventListener('click', (e) => {
  if (e.target.closest('[data-backup]')) {
    const t = backupText(),
      copy = () =>
        navigator.clipboard
          ?.writeText(t)
          .then(() => toast('הגיבוי הועתק. הדביקו אותו בפתק או בהודעה לעצמכם.'))
          .catch(() => toast('לא הצלחנו לשמור את הגיבוי כאן'));
    if (
      !download(`neto-backup-${day()}.json`, t, 'application/json', () => toast('הגיבוי נשמר בהורדות'), copy)
    )
      copy();
    return;
  }
  if (e.target.closest('[data-restore]')) {
    bkPending = '';
    sheet({
      title: 'שחזור מגיבוי',
      danger: true,
      ok: 'שחזור',
      body: `${ACCT ? '<p>השחזור לא משנה את מה ששמור בחשבון. אם לא בטוח שאפשר לשחזר, שום דבר לא ישתנה.</p>' : '<p>השחזור מחליף את ההתקדמות שיש עכשיו במכשיר הזה.</p>'}<label class="fld"><span class="flab">קובץ גיבוי</span><input type="file" id="bkFile" accept=".json,application/json"></label>
 <label class="fld"><span class="flab">או הדביקו כאן את הגיבוי</span><textarea id="bkText" rows="3" dir="ltr"></textarea></label>`,
      onOk: () => {
        // the sheet is gone by now: use the text kept from the box
        if (ACCT) return void restoreAccount(bkPending);
        if (restoreBackup(bkPending)) {
          route();
          toast('ההתקדמות שוחזרה');
        } else toast('זה לא נראה כמו גיבוי של נטו. שום דבר לא השתנה.');
      },
    });
  }
});
// the text in the restore sheet (pasted or read from a file)
let bkPending = '';
document.addEventListener('input', (e) => {
  if (e.target.id === 'bkText') bkPending = e.target.value;
});
// the sheet lives outside #app: read a chosen backup file into the text box
document.addEventListener('change', (e) => {
  if (e.target.id !== 'bkFile' || !e.target.files[0]) return;
  e.target.files[0].text().then((t) => {
    bkPending = t;
    if ($('bkText')) $('bkText').value = t;
  });
});
