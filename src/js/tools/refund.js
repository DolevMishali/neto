// Tool: am I owed a tax refund?
/* ===== tax refund check ===== */
const RFQ = [
  'עבדתי רק חלק מהשנה (למשל אחרי צבא או לימודים)',
  'עבדתי בשתי עבודות בלי תיאום מס',
  'סיימתי תואר אקדמי או לימודי מקצוע',
  'נולד לי ילד, או שיש לי ילדים מתחת לגיל 18',
  'שירתתי במילואים 30 ימים ומעלה בשנה',
  'הפקדתי לפנסיה באופן עצמאי, או תרמתי לעמותה מוכרת',
];
// "N days left" for the closing tax year, shared with the home-page banner
const rfDaysTxt = (n) => (n === 0 ? 'היום הוא היום האחרון' : n === 1 ? 'נשאר יום אחד' : `נשארו ${n} ימים`);
// the open tax years; the oldest is marked when it is about to close
function rfYears() {
  const W = refundWindow(new Date());
  return `<section class="tbox rfy" aria-labelledby="rfyH"><h2 id="rfyH">אפשר לבקש החזר על השנים</h2>
 <div class="rfyl">${W.years.map((y) => `<span${W.soon && y === W.oldest ? ' class="exp"' : ''}>${y}</span>`).join('')}</div>
 ${W.soon ? flag('warn', `<b>שנת המס ${W.oldest} נסגרת ב-${W.lastDay}.</b> ${rfDaysTxt(W.daysLeft)} לבקש עליה החזר. אחרי זה הכסף נשאר אצל המדינה.`) : ''}
 <a class="rowlink" href="#tool-rguide"><span>מעקב לפי שנה: מה לאסוף ומה כבר הגשתי</span>${CHEV}</a>
 <button class="rowlink rfcal" data-rfcal="1"><span>הוספת התאריך האחרון ליומן</span>${CHEV}</button></section>`;
}
// answers, kept in S.rf so they survive a reload (one bool per RFQ item)
function rfState() {
  const old = Array.isArray(S.rf) ? S.rf : [];
  if (old.length !== RFQ.length) S.rf = RFQ.map((_, i) => old[i] === true);
  return S.rf;
}
function refundPage() {
  app.innerHTML = `${backBtn('tools', 'כלים')}<div class="ph" style="padding-top:8px"><div><h1>מגיע לי החזר מס?</h1><p>סמנו מה קרה לך בשנים האחרונות</p></div></div>
 ${rfYears()}
 ${RFQ.map((q, i) => `<button class="tgl" role="switch" aria-checked="${rfState()[i]}" data-rf="${i}"><span>${q}</span><span class="sw" aria-hidden="true"></span></button>`).join('')}
 <div id="rfRes" aria-live="polite"></div>`;
  rfRes();
}
function rfRes() {
  const k = rfState().filter(Boolean).length,
    el = $('rfRes');
  if (!el) return;
  const [h, s, c] =
    k >= 2
      ? ['יש סיכוי טוב להחזר', `${k} סיבות שכדאי לבדוק, עד ${RATES.refundYears.v} שנים אחורה`, 'var(--ok)']
      : k === 1
        ? ['שווה לבדוק', 'סיבה אחת יכולה להספיק להחזר', 'var(--xp)']
        : ['כנראה שאין החזר', 'אבל אם משהו השתנה, חזרו לכאן', 'var(--mute)'];
  el.innerHTML = `<div class="res" style="margin-top:8px;border-top:5px solid ${c}"><b style="font-size:1.3rem">${h}</b><p class="lbl" style="margin:4px 0 0">${s}</p></div>
 ${
   k
     ? `<div class="tbox"><h2>איך מגישים, צעד אחר צעד</h2><ol class="steps"><li>אוספים טופס 106 מכל מעסיק, לכל שנה שבודקים.</li><li>נכנסים לאזור האישי באתר רשות המסים.</li><li>ממלאים בקשה להחזר מס לשכירים, עד ${RATES.refundYears.v} שנים אחורה. זה בחינם, ואין צורך ביועץ.</li><li>מצרפים אישורים: תואר, מילואים, קבלות על תרומות או הפקדות.</li><li>ההחזר מגיע לחשבון הבנק, עם הצמדה וריבית.</li></ol>
 <a class="rowlink" href="${KZ('החזר מס הכנסה לשכירים')}" target="_blank" rel="noopener" style="margin:10px 0 0"><span>כל זכות: החזר מס לשכירים</span>${CHEV}</a></div>`
     : ''
 }
 <a class="rowlink" href="#topic-tax"><span>שיעור: מס הכנסה בשפה פשוטה</span>${CHEV}</a>
 ${srcLine('refundYears')}
 <p class="disc">בדיקה כללית לצורכי לימוד. הזכאות בפועל נקבעת לפי הנתונים המלאים שלך.</p>`;
}
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rf]');
  if (!b) return;
  const i = +b.dataset.rf;
  const rf = rfState();
  rf[i] = !rf[i];
  b.setAttribute('aria-checked', rf[i]);
  save();
  if (navigator.vibrate) navigator.vibrate(8);
  rfRes();
});
// calendar reminder for the last day to claim the oldest open tax year
function rfCalEvent() {
  const W = refundWindow(new Date());
  return {
    uid: 'neto-refund-' + W.oldest,
    title: `החזר מס על ${W.oldest}: היום האחרון לבקש`,
    desc: `אפשר לבקש החזר מס על שנת ${W.oldest} עד ה-${W.lastDay}, בחינם, באזור האישי באתר רשות המסים. מה צריך: טופס 106 מכל מעסיק באותה שנה.`,
    url: KZ('החזר מס הכנסה לשכירים'),
    date: new Date(new Date().getFullYear(), 11, 31),
  };
}
// calendar sheet: Google Calendar link, or an .ics download where files can be saved
function calSheet(ev, file) {
  sheet({
    title: 'תזכורת ביומן',
    body: `<p>${ev.desc.split(',')[0]}. התזכורת תופיע שבוע לפני.</p><a class="rowlink" href="${gcalLink(ev)}" target="_blank" rel="noopener"><span>הוספה ל-Google Calendar</span>${CHEV}</a>`,
    ok: 'הורדת קובץ ליומן (ics)',
    onOk: () => {
      const no = () => toast('כאן אי אפשר להוריד קבצים. אפשר להוסיף דרך Google Calendar.');
      if (!download(file, icsEvent(ev), 'text/calendar;charset=utf-8', null, no)) no();
    },
  });
}
app.addEventListener('click', (e) => {
  if (!e.target.closest('[data-rfcal]')) return;
  const ev = rfCalEvent();
  calSheet(ev, `neto-refund-${ev.uid.split('-').pop()}.ics`);
});
