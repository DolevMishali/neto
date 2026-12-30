// Settings actions; accessibility, privacy, and terms of use pages.
function setLang(code) {
  if (code === LANG) return;
  S.lang = code;
  save(true);
  location.reload();
}
app.addEventListener('click', (e) => {
  const l = e.target.closest('[data-lang]');
  if (l) {
    langFold(false);
    return setLang(l.dataset.lang);
  }
  const t = e.target.closest('[data-theme-set]');
  if (t) {
    S.theme = t.dataset.themeSet;
    save();
    header();
    profilePage();
    focusBack(t);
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
      body: '<p><b>יימחקו:</b> שיעורים שהושלמו, מבחני סוף נושא, נקודות, רצף, הישגים, שאלות לחזרה, התקציב החודשי והתשובות שסימנת בכלים.</p><p><b>יישארו:</b> השפה, התצוגה, הפרטים מההיכרות, הרילס ששמרת ומה שנשמר במצב כיתה.</p><p>אי אפשר לבטל את זה.</p>',
      onOk: () => {
        resetProgress();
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

// Who runs Neto and how to reach them: shown on the terms page and the accessibility statement.
// TODO: the contact email is still to be filled in by the owner.
const OPERATOR = { name: 'דולב משעלי', email: '' };
const opName = () => OPERATOR.name || '(שם המפעיל יתווסף כאן)';
const opMail = () =>
  OPERATOR.email
    ? `<a href="mailto:${esc(OPERATOR.email)}" dir="ltr">${esc(OPERATOR.email)}</a>`
    : '(כתובת המייל תתווסף כאן)';

// back from the terms, privacy and accessibility pages: settings, or the class screens in class mode
const infoBack = () => (clsOn() ? backBtn('', 'מצב כיתה') : backBtn('settings', 'הגדרות'));
function a11yPage() {
  app.innerHTML = `${infoBack()}<h1 class="ptitle">הצהרת נגישות</h1><div class="prose">
 <p>נטו נבנתה כך שכל אחד יוכל להשתמש בה, כולל אנשים עם מוגבלות, ברוח תקן ישראלי 5568 והנחיות WCAG 2.1 ברמה AA.</p>
 <h2>מה עשינו</h2><p>• ניווט מלא במקלדת, עם סימון פוקוס ברור<br>• תוויות לקוראי מסך לכל כפתור, שדה ותרשים<br>• ניגודיות צבעים לפי התקן, בתצוגה כהה ובהירה<br>• אפשרות להגדלת טקסט בהגדרות<br>• כיבוי אנימציות למי שביקש זאת במערכת ההפעלה<br>• בשאלות אפשר לבחור תשובה גם במקשי 1 עד 4</p>
 <h2>מה עוד לא מושלם</h2><p>תרשימים במחשבונים מוצגים גם כטקסט, אבל לא כטבלה מלאה. קובצי PDF של תלושים שמעלים תלויים במבנה הקובץ.</p>
 <h2>נתקלתם בבעיה?</h2><p>ספרו לנו מה ניסיתם לעשות ובאיזה מכשיר, ונטפל בזה.</p><p>פניות בנושא נגישות: ${opMail()}</p>
 <p class="mut">ההצהרה עודכנה בדצמבר 2026. <a href="#terms">תנאי שימוש ופרטיות</a></p></div>`;
}
function privacyPage() {
  app.innerHTML = fillRates(`${infoBack()}<h1 class="ptitle">פרטיות ומקורות המידע</h1><div class="prose">
 <p><a href="#terms">תנאי שימוש ופרטיות: מי מפעיל את נטו, מה נשמר ומי עוד רואה מה</a></p>
 <h2>הנתונים שלך</h2><p>${ACCT ? accData() : `אין הרשמה ואין שרת. ההתקדמות, הגיל וההגדרות נשמרים רק בדפדפן במכשיר שלך. תלוש שמעלים נקרא במכשיר בלבד ולא נשלח לשום מקום.`}</p><p>כששואלים את נטו בצ'אט, השאלה נשלחת למודל AI כדי לקבל תשובה. אל תכתבו שם מספרי זהות, חשבון או סיסמאות.</p>
 <h2>מאיפה המידע</h2><p>הנתונים בשיעורים ובמחשבונים מבוססים על מקורות רשמיים: <a href="https://www.btl.gov.il" target="_blank" rel="noopener">המוסד לביטוח לאומי</a>, <a href="https://www.gov.il/he/departments/israel_tax_authority" target="_blank" rel="noopener">רשות המסים</a>, <a href="https://www.gov.il/he/departments/capital_market_insurance_and_savings_authority" target="_blank" rel="noopener">רשות שוק ההון</a> ו<a href="https://www.kolzchut.org.il" target="_blank" rel="noopener">כל זכות</a>. הסכומים נכונים לשנת {{VY}} ומתעדכנים פעם בשנה.</p>
 <h2>המספרים באפליקציה ומקורותיהם</h2><p>כל מספר שמשתנה משנה לשנה מרוכז במקום אחד, עם המקור ומתי הוא בתוקף. גרסת הנתונים: ${RATES_V}.</p>
 <ul class="srcl">${Object.entries(RATES)
   .map(
     ([k, r]) =>
       `<li><b>${r.t}</b><span class="v" dir="ltr">${rateTxt(k, r)}</span><span>בתוקף: ${r.eff} · מקור: <a href="${r.url}" target="_blank" rel="noopener">${r.src}</a></span>${r.note ? `<small>${r.note}</small>` : ''}</li>`,
   )
   .join('')}</ul>
 <h2>הנחות להמחשה (לא כללים)</h2><p>במחשבונים יש גם הנחות שנועדו להמחיש. הן לא כלל ולא תחזית:</p>
 <ul class="srcl">${ASSUME.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul>
 <h2>זה לא ייעוץ</h2><p>נטו מלמדת ומסבירה. היא לא מחליפה ייעוץ פנסיוני, השקעות, מס או משפטי שמותאם אליך. לפני החלטה גדולה, בדקו מול גורם מוסמך.</p></div>`);
}

// Terms of use + privacy notice in one page. DRAFT for review by a lawyer before wide release or
// making money from the app; keep the facts here true to the code (what is stored, what is sent).
function termsPage() {
  app.innerHTML = `${infoBack()}<h1 class="ptitle">תנאי שימוש ופרטיות</h1><div class="prose">
 <p class="mut">עודכן בדצמבר 2026</p>
 <h2>מי מפעיל את נטו</h2><p>נטו מופעלת על ידי ${opName()}. לפניות: ${opMail()}</p>
 <h2>מה זה נטו</h2><p>אפליקציה ללימוד כסף וזכויות בישראל: שיעורים, מחשבונים וכלים. ${ACCT ? 'השימוש בחינם, למי שהוזמנו.' : 'השימוש בחינם ובלי הרשמה.'}</p>
 <h2>זה לא ייעוץ</h2><p>התוכן הוא מידע כללי לצורכי לימוד. הוא לא ייעוץ השקעות, לא ייעוץ פנסיוני, לא ייעוץ מס ולא ייעוץ משפטי, והוא לא מותאם למצב האישי שלך. המחשבונים מציגים הערכות לפי הנחות, לא תחזית ולא המלצה. לפני החלטה, בדקו מול הגוף הרשמי או מול בעל רישיון.</p>
 <h2>גבולות האחריות</h2><p>אנחנו משתדלים שהמידע יהיה מדויק ומעודכן, עם מקור לכל מספר, אבל ייתכנו טעויות, והחוקים והסכומים משתנים. האפליקציה ניתנת כמו שהיא. ככל שהחוק מאפשר, מפעיל נטו לא אחראי לנזק שנגרם מהחלטה שהתקבלה על סמך התוכן.</p>
 <h2>גיל</h2><p>נטו מיועדת לגיל 12 ומעלה. חלק מהתוכן, כמו השקעות ופרישה, מיועד למבוגרים. מתחת לגיל 18, כדאי להשתמש בה עם הורה או מורה.</p>
 <h2>מה נשמר ואיפה</h2><p>${ACCT ? accData() : `אין הרשמה ואין לנטו שרת. מה שמזינים, כמו גיל, מצב תעסוקתי, התקדמות, תשובות בכלים ותקציב, נשמר רק בדפדפן במכשיר שלך. תלוש שמעלים נקרא במכשיר ולא נשלח לשום מקום. גיבוי שמייצאים מכיל את כל הנתונים האלה, אז שמרו אותו במקום בטוח. כדי למחוק הכול, מוחקים את נתוני האתר בהגדרות הדפדפן.`}</p>
 <h2>מי עוד רואה מה</h2><p>${ACCT ? accHosts() : `• האתר שמארח את נטו (היום claude.ai של Anthropic) מקבל את הפרטים הרגילים שכל דפדפן שולח כשדף נטען, כמו כתובת IP.<br>• כשמשתמשים בצ'אט של נטו בתוך Claude, השאלה והשיעור שפתוח נשלחים למודל AI של Anthropic כדי לקבל תשובה. אל תכתבו שם מספרי זהות, חשבון או סיסמאות.`}<br>• קישורים לאתרים כמו כל זכות, ביטוח לאומי ורשות המסים, והכפתור להוספה ליומן Google, פותחים אתר אחר עם תנאים משלו.<br>• הגופנים וקורא ה-PDF מגיעים עם האפליקציה עצמה, בלי פנייה לשרת אחר.</p>
 <h2>שינויים בתנאים</h2><p>אם התנאים ישתנו, נעדכן את הדף הזה ואת התאריך שבראשו.</p>
 <h2>יצירת קשר</h2><p>שאלות, טעות שמצאתם או בקשה בנושא פרטיות: ${opMail()}</p>
 <p><a href="#privacy">כל המספרים ומקורותיהם</a> · <a href="#a11y">הצהרת נגישות</a></p></div>`;
}
// the globe's list (langGlobe in profile.js): opens and closes, also with Escape or a press elsewhere
function langFold(open, focus = true) {
  const b = $('langB'),
    l = $('langL');
  if (!b || !l || l.hidden === !open) return;
  l.hidden = !open;
  b.setAttribute('aria-expanded', open);
  if (focus) (open ? l.querySelector('[aria-checked=true]') : b).focus();
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-langopen]')) langFold($('langL').hidden);
  else if (!e.target.closest('.langl')) langFold(false, false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') langFold(false);
});
