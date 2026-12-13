// Backup and restore: move progress to another device with no account, as a file or pasted text.
// The backup is the stored state S wrapped as {app, v, date, data}; restore runs it through sanitize().
function backupText() {
  return JSON.stringify({ app: 'neto', v: SCHEMA, date: day(), data: S });
}
// replace S with a backup; false (and nothing changed) when the text is not a Neto backup
function restoreBackup(text) {
  let b = null;
  try {
    b = JSON.parse(String(text).trim());
  } catch (e) {}
  if (!b || b.app !== 'neto' || !b.data || typeof b.data !== 'object' || Array.isArray(b.data)) return false;
  S = Object.assign(JSON.parse(DEFAULTS), sanitize(b.data).out);
  save(true);
  return true;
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
      body: `<p>השחזור מחליף את ההתקדמות שיש עכשיו במכשיר הזה.</p>
 <label class="fld"><span class="flab">קובץ גיבוי</span><input type="file" id="bkFile" accept=".json,application/json"></label>
 <label class="fld"><span class="flab">או הדביקו כאן את הגיבוי</span><textarea id="bkText" rows="3" dir="ltr"></textarea></label>`,
      onOk: () => {
        // the sheet is gone by now: use the text kept from the box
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
