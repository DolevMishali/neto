// Tool: am I owed a tax refund?
/* ===== tax refund check ===== */
const RF = [false, false, false, false, false, false];
const RFQ = [
  'עבדתי רק חלק מהשנה (למשל אחרי צבא או לימודים)',
  'עבדתי בשתי עבודות בלי תיאום מס',
  'סיימתי תואר אקדמי או לימודי מקצוע',
  'נולד לי ילד, או שיש לי ילדים מתחת לגיל 18',
  'שירתתי במילואים 30 ימים ומעלה בשנה',
  'הפקדתי לפנסיה באופן עצמאי, או תרמתי לעמותה מוכרת',
];
function refundPage() {
  app.innerHTML = `${backBtn('tools', 'כלים')}<div class="ph" style="padding-top:8px"><div><h1>מגיע לי החזר מס?</h1><p>סמנו מה קרה לך בשנים האחרונות</p></div></div>
 ${RFQ.map((q, i) => `<button class="tgl" role="switch" aria-checked="${RF[i]}" data-rf="${i}"><span>${q}</span><span class="sw" aria-hidden="true"></span></button>`).join('')}
 <div id="rfRes" aria-live="polite"></div>`;
  rfRes();
}
function rfRes() {
  const k = RF.filter(Boolean).length,
    el = $('rfRes');
  if (!el) return;
  const [h, s, c] =
    k >= 2
      ? ['יש סיכוי טוב להחזר', `${k} סיבות שכדאי לבדוק, עד 6 שנים אחורה`, 'var(--ok)']
      : k === 1
        ? ['שווה לבדוק', 'סיבה אחת יכולה להספיק להחזר', 'var(--xp)']
        : ['כנראה שאין החזר', 'אבל אם משהו השתנה, חזרו לכאן', 'var(--mute)'];
  el.innerHTML = `<div class="res" style="margin-top:8px;border-top:5px solid ${c}"><b style="font-size:1.3rem">${h}</b><p class="lbl" style="margin:4px 0 0">${s}</p></div>
 ${
   k
     ? `<div class="tbox"><h2>איך מגישים, צעד אחר צעד</h2><ol class="steps"><li>אוספים טופס 106 מכל מעסיק, לכל שנה שבודקים.</li><li>נכנסים לאזור האישי באתר רשות המסים.</li><li>ממלאים בקשה להחזר מס לשכירים, עד 6 שנים אחורה. זה בחינם, ואין צורך ביועץ.</li><li>מצרפים אישורים: תואר, מילואים, קבלות על תרומות או הפקדות.</li><li>ההחזר מגיע לחשבון הבנק, עם הצמדה וריבית.</li></ol>
 <a class="rowlink" href="${KZ('החזר מס הכנסה לשכירים')}" target="_blank" rel="noopener" style="margin:10px 0 0"><span>כל זכות: החזר מס לשכירים</span>${CHEV}</a></div>`
     : ''
 }
 <a class="rowlink" href="#topic-tax"><span>שיעור: מס הכנסה בשפה פשוטה</span>${CHEV}</a>
 <p class="disc">בדיקה כללית לצורכי לימוד. הזכאות בפועל נקבעת לפי הנתונים המלאים שלך.</p>`;
}
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rf]');
  if (!b) return;
  const i = +b.dataset.rf;
  RF[i] = !RF[i];
  b.setAttribute('aria-checked', RF[i]);
  if (navigator.vibrate) navigator.vibrate(8);
  rfRes();
});
