// Settings actions; accessibility and privacy pages.
app.addEventListener('click', (e) => {
  const l = e.target.closest('[data-lang]');
  if (l) {
    if (l.dataset.lang !== (S.lang || 'he')) {
      S.lang = l.dataset.lang;
      save(true);
      location.reload();
    }
    return;
  }
  const t = e.target.closest('[data-theme-set]');
  if (t) {
    S.theme = t.dataset.themeSet;
    save();
    header();
    profilePage();
    return;
  }
  const rg = e.target.closest('[data-reelgo]');
  if (rg) {
    REELGO = rg.dataset.reelgo;
    location.hash = 'reels';
    return;
  }
  // in-app confirmation: window.confirm() can be blocked inside an embedded page
  if (e.target.closest('[data-reset]'))
    sheet({
      title: 'לאפס את ההתקדמות?',
      danger: true,
      ok: 'כן, לאפס',
      body: '<p><b>יימחקו:</b> שיעורים שהושלמו, נקודות, רצף, הישגים ושאלות לחזרה.</p><p><b>יישארו:</b> השפה, התצוגה, הפרטים מההיכרות והרילס ששמרת.</p><p>אי אפשר לבטל את זה.</p>',
      onOk: () => {
        S.done = {};
        S.xp = 0;
        S.streak = 0;
        S.last = '';
        S.miss = {};
        S.mdue = {};
        S.ach = {};
        S.days = [];
        save(true);
        profilePage();
        toast('ההתקדמות אופסה');
        const h = app.querySelector('h1');
        if (h) {
          h.tabIndex = -1;
          h.focus();
        }
      },
    });
});

function a11yPage() {
  app.innerHTML = `${backBtn('settings', 'הגדרות')}<h1 class="ptitle">הצהרת נגישות</h1><div class="prose">
 <p>נטו נבנתה כך שכל אחד יוכל להשתמש בה, כולל אנשים עם מוגבלות, ברוח תקן ישראלי 5568 והנחיות WCAG 2.1 ברמה AA.</p>
 <h2>מה עשינו</h2><p>• ניווט מלא במקלדת, עם סימון פוקוס ברור<br>• תוויות לקוראי מסך לכל כפתור, שדה ותרשים<br>• ניגודיות צבעים לפי התקן, בתצוגה כהה ובהירה<br>• אפשרות להגדלת טקסט בהגדרות<br>• כיבוי אנימציות למי שביקש זאת במערכת ההפעלה<br>• בשאלות אפשר לבחור תשובה גם במקשי 1 עד 4</p>
 <h2>מה עוד לא מושלם</h2><p>תרשימים במחשבונים מוצגים גם כטקסט, אבל לא כטבלה מלאה. קובצי PDF של תלושים שמעלים תלויים במבנה הקובץ.</p>
 <h2>נתקלתם בבעיה?</h2><p>ספרו לנו מה ניסיתם לעשות ובאיזה מכשיר, ונטפל בזה.</p></div>`;
}
const rateTxt = (k, r) =>
  k === 'tax'
    ? r.v.map((x) => Math.round(x[1] * 100) + '%').join(' · ')
    : Array.isArray(r.v)
      ? r.v.map((x) => Math.round(x * 100) + '%').join(' · ')
      : r.f === 'n'
        ? String(r.v)
        : r.f === '%'
          ? (r.v < 1 ? +(r.v * 100).toFixed(1) : r.v) + '%'
          : (Number.isInteger(r.v) ? nf0(r.v) : nf(r.v)) + ' ₪';
function privacyPage() {
  app.innerHTML = `${backBtn('settings', 'הגדרות')}<h1 class="ptitle">פרטיות ומקורות המידע</h1><div class="prose">
 <h2>הנתונים שלך</h2><p>אין הרשמה ואין שרת. ההתקדמות, הגיל וההגדרות נשמרים רק בדפדפן במכשיר שלך. תלוש שמעלים נקרא במכשיר בלבד ולא נשלח לשום מקום.</p><p>כששואלים את נטו בצ'אט, השאלה נשלחת למודל AI כדי לקבל תשובה. אל תכתבו שם מספרי זהות, חשבון או סיסמאות.</p>
 <h2>מאיפה המידע</h2><p>הנתונים בשיעורים ובמחשבונים מבוססים על מקורות רשמיים: <a href="https://www.btl.gov.il" target="_blank" rel="noopener">המוסד לביטוח לאומי</a>, <a href="https://www.gov.il/he/departments/israel_tax_authority" target="_blank" rel="noopener">רשות המסים</a>, <a href="https://www.gov.il/he/departments/capital_market_insurance_and_savings_authority" target="_blank" rel="noopener">רשות שוק ההון</a> ו<a href="https://www.kolzchut.org.il" target="_blank" rel="noopener">כל זכות</a>. הסכומים נכונים לשנת 2026 ומתעדכנים פעם בשנה.</p>
 <h2>המספרים באפליקציה ומקורותיהם</h2><p>כל מספר שמשתנה משנה לשנה מרוכז במקום אחד, עם המקור ומתי הוא בתוקף. גרסת הנתונים: ${RATES_V}.</p>
 <ul class="srcl">${Object.entries(RATES)
   .map(
     ([k, r]) =>
       `<li><b>${r.t}</b><span class="v" dir="ltr">${rateTxt(k, r)}</span><span>בתוקף: ${r.eff} · מקור: <a href="${r.url}" target="_blank" rel="noopener">${r.src}</a></span>${r.note ? `<small>${r.note}</small>` : ''}</li>`,
   )
   .join('')}</ul>
 <h2>הנחות להמחשה (לא כללים)</h2><p>במחשבונים יש גם הנחות שנועדו להמחיש. הן לא כלל ולא תחזית:</p>
 <ul class="srcl">${ASSUME.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul>
 <h2>זה לא ייעוץ</h2><p>נטו מלמדת ומסבירה. היא לא מחליפה ייעוץ פנסיוני, השקעות, מס או משפטי שמותאם אליך. לפני החלטה גדולה, בדקו מול גורם מוסמך.</p></div>`;
}
