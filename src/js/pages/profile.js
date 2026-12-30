// Page: profile and settings.
// weekday letters in the interface language, always Gregorian with Western digits
const DATE_LOC = {
  he: 'he-IL',
  en: 'en-GB',
  ar: 'ar-u-nu-latn',
  ru: 'ru-RU',
  am: 'am-ET-u-ca-gregory-nu-latn',
};
// the language picker (settings, and the first onboarding screen); each name is written in its own language
const LANG_NAMES = [
  ['he', 'עברית'],
  ['en', 'English'],
  ['ar', 'العربية'],
  ['ru', 'Русский'],
  ['am', 'አማርኛ'],
];
const langPick = (lbl) =>
  `<div class="segd langs" role="radiogroup" aria-labelledby="${lbl}">${LANG_NAMES.map(
    ([k, t]) =>
      `<button role="radio" aria-checked="${LANG === k}" data-lang="${k}" lang="${k}">${t}</button>`,
  ).join('')}</div>`;
// the same choice folded into a globe, for a new visitor: the list opens on a press and closes once a language is
// chosen (settings.js). The label is in English too, for someone who does not read the language on screen.
// named: also write the language in use beside the globe (onboarding, where there is room)
const langGlobe = (named) =>
  `<span class="langw"><button class="langb${named ? ' named' : ''}" data-langopen="1" aria-expanded="false" aria-controls="langL" aria-label="${'שפה · Language'}: ${LANG_NAMES.find((x) => x[0] === LANG)[1]}" id="langB">${SV('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3.5 6 3.5 9s-.5 6-3.5 9c-3-3-3.5-6-3.5-9s.5-6 3.5-9z', 1.8)}${named ? LANG_NAMES.find((x) => x[0] === LANG)[1] : ''}</button><span class="langl" id="langL" hidden>${langPick('langB')}</span></span>`;
/* ===== profile ===== */
function profilePage() {
  document.body.classList.remove('onb');
  const n = ALL.filter((l) => S.done[l.id] != null).length,
    days = S.days || [];
  const ints = (S.ints || []).map((i) => INTS[i] && INTS[i][0]).filter(Boolean);
  const wk = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    wk.push({
      k: day(d),
      l: d.toLocaleDateString(DATE_LOC[document.documentElement.lang] || 'he-IL', {
        weekday: 'narrow',
      }),
      t: i === 0,
    });
  }
  const act = wk.filter((w) => days.includes(w.k)).length;
  if (checkAch().length) save(); // achievements earned before this version are recorded quietly
  const lv = level(),
    got = ACH.filter((a) => S.ach[a[0]]).length,
    saved = REELS.filter((r) => S.rs && S.rs[r.id]);
  app.innerHTML =
    fillRates(`<div class="ph"><div><h1>פרופיל</h1><p>${profLine() || 'עוד לא סיפרת עלייך'}</p></div><button class="smallbtn" data-obedit="1">עריכה</button></div>
 ${ints.length ? `<p class="mut">${ints.slice(0, 3).join(', ')}</p>` : ''}
 ${noteHTML({
   cat: 'rights',
   cls: 'lvn',
   k1: 'הרמה שלך',
   k2: `${lv.into} מתוך ${lv.need} נקודות`,
   title: `רמה ${lv.n}`,
   sub: `עוד ${lv.need - lv.into} נקודות לרמה ${lv.n + 1}`,
   val: lv.n,
   extra: `<span class="lvbar" role="progressbar" aria-label="התקדמות לרמה הבאה" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${lv.pct}" style="--from:0;--to:${lv.pct / 100}"><i></i></span>`,
 })}
 <div class="stats3"><div><b class="num y">${S.xp}</b><span>נקודות</span></div><div><b class="num" dir="ltr">${n}/${myN()}</b><span>שיעורים</span></div><div><b class="num f">${S.streak}</b><span>ימי רצף</span></div></div>
 <div class="week" role="img" aria-label="פעילות השבוע: ${act} מתוך 7 ימים">${wk
   .map((w) => {
     const on = days.includes(w.k);
     return `<span><i class="${on ? (w.t ? 'td' : 'on') : ''}" style="height:${on ? (w.t ? 40 : 28) : 4}px"></i><em>${w.l}</em></span>`;
   })
   .join('')}</div>
 <p class="goalr${goalDone() ? ' on' : ''}">${SV(goalDone() ? 'M5 12l5 5 9-10' : 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', 2.4)}${goalDone() ? 'היעד היומי הושלם: שיעור אחד היום' : 'היעד היומי: שיעור אחד. עוד לא היום'}</p>
 <h2 class="lbl">חותמות · ${got} מתוך ${ACH.length}</h2>
 <ul class="achs">${ACH.map(([id, t, d], i) => {
   const on = S.ach && S.ach[id];
   return `<li class="ach${on ? ' on' : ''}" style="--r:${i % 2 ? 6 : -8}deg"><span class="ai" aria-hidden="true">${on ? i + 1 : SV('M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z', 2)}</span><b>${t}</b><small>${d}</small><span class="sr">${on ? 'הושג' : 'עוד לא הושג'}</span></li>`;
 }).join('')}</ul>
 ${saved.length ? `<div class="sech"><h2>רילס ששמרת</h2></div>${saved.map((r) => `<button class="rowlink" data-reelgo="${r.id}"><span>${r.title}</span>${CHEV}</button>`).join('')}` : ''}
 ${STORE.mem ? `<p class="flagline">${SV(FLAG.warn, 2.2)}הדפדפן הזה לא מאפשר שמירה. ההתקדמות תישמר רק עד שהדף ייסגר.</p>` : ''}
 ${ACCT ? accProfile() : ''}
 <h2 class="lbl" id="setH">הגדרות ונגישות</h2>
 <h3 class="slbl" id="setClass">מצב כיתה</h3>
 <button class="rowlink" data-clsmode="1"><span class="lt"><b>מעבר למצב כיתה</b><small>למורים ולתלמידים בשיעור: המורה פותח/ת כיתה, התלמידים נכנסים עם קוד</small></span>${CHEV}</button>
 <h3 class="slbl" id="setLang">שפה</h3>
 ${langPick('setLang')}
 <h3 class="slbl" id="setTheme">מראה</h3>
 <div class="segd" role="radiogroup" aria-labelledby="setTheme">${[
   ['auto', 'לפי המכשיר'],
   ['dark', 'כהה'],
   ['light', 'בהיר'],
 ]
   .map(
     ([k, t]) =>
       `<button role="radio" aria-checked="${(S.theme || 'auto') === k}" data-theme-set="${k}">${t}</button>`,
   )
   .join('')}</div>
 <h3 class="slbl" id="setSize">גודל טקסט</h3>
 <div class="tsize" role="radiogroup" aria-labelledby="setSize">${[
   [0, 'טקסט רגיל'],
   [1, 'טקסט גדול'],
 ]
   .map(
     ([k, t]) =>
       `<button role="radio" class="s${k}" aria-checked="${!!S.big === !!k}" aria-label="${t}" data-bigset="${k}">א</button>`,
   )
   .join('')}<span>ככה ייראה הטקסט</span></div>
 ${backupHTML()}
 <button class="rowlink" data-reset="1" style="color:var(--bad)"><span>איפוס התקדמות</span></button>
 <p class="privl">${IC.lock}<span>${ACCT ? 'ההתקדמות נשמרת בחשבון שלך.' : 'הכול נשמר רק במכשיר שלך.'} <a href="#terms">תנאי שימוש ופרטיות</a> · <a href="#privacy">מקורות המידע</a> · <a href="#a11y">הצהרת נגישות</a></span></p>
 <button class="rowlink" data-about="1"><span>אודות נטו</span>${CHEV}</button>
 <p class="disc">נטו · התוכן נבדק לאחרונה ב{{V}}</p>`);
}
app.addEventListener('click', (e) => {
  const bt = e.target.closest('[data-bigset]');
  if (bt) {
    S.big = bt.dataset.bigset === '1';
    save();
    header();
    profilePage();
    focusBack(bt);
    return;
  }
  if (e.target.closest('[data-obedit]')) {
    OB = { step: 0, age: S.age || '', st: [...stList()], ints: [...(S.ints || [])], edit: 1 };
    obPage();
    return;
  }
});
