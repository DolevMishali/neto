// Page: profile and settings.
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
      l: d.toLocaleDateString(document.documentElement.lang === 'en' ? 'en-GB' : 'he-IL', {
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
  app.innerHTML = `<div class="ph"><div><h1>פרופיל</h1></div></div>
 <div class="card pcard"><span class="pav">${SV('M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6', 2.2)}</span><span class="tx"><b>${profLine() || 'עוד לא סיפרת עלייך'}</b><span>${ints.length ? ints.slice(0, 3).join(', ') : 'ההמלצות מותאמות לפי הגיל, המצב והתחומים'}</span></span><button class="smallbtn" data-obedit="1">עריכה</button></div>
 <div class="card" style="margin-top:14px">
  <div class="k3" style="text-align:center"><div style="background:none;padding:0"><b style="color:var(--home)">${S.streak}</b><span>ימי רצף</span></div><div style="background:none;padding:0"><b>${n}/${ALL.length}</b><span>שיעורים</span></div><div style="background:none;padding:0"><b style="color:var(--link)">${S.xp}</b><span>נקודות</span></div></div>
  <div class="week" role="img" aria-label="פעילות השבוע: ${act} מתוך 7 ימים">${wk
    .map((w) => {
      const on = days.includes(w.k);
      return `<span><i class="${on ? (w.t ? 'td' : 'on') : ''}" style="height:${on ? (w.t ? 60 : 40) : 6}px"></i><em>${w.l}</em></span>`;
    })
    .join('')}</div>
 </div>
 <div class="card lvcard"><div class="t1"><b>רמה ${lv.n}</b><span>עוד ${lv.need - lv.into} נקודות לרמה ${lv.n + 1}</span></div>
  <span class="lvbar" role="progressbar" aria-label="התקדמות לרמה הבאה" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${lv.pct}" style="--from:0;--to:${lv.pct / 100}"><i></i></span>
  <p class="goalr${goalDone() ? ' on' : ''}">${SV(goalDone() ? 'M5 12l5 5 9-10' : 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', 2.4)}${goalDone() ? 'היעד היומי הושלם: שיעור אחד היום' : 'היעד היומי: שיעור אחד. עוד לא היום'}</p></div>
 <div class="sech"><h2>הישגים</h2><span class="mut">${got} מתוך ${ACH.length}</span></div>
 <ul class="achs">${ACH.map(([id, t, d]) => {
   const on = S.ach && S.ach[id];
   return `<li class="ach${on ? ' on' : ''}"><span class="ai" aria-hidden="true">${SV(on ? 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z' : 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z', 2)}</span><b>${t}</b><small>${d}</small><span class="sr">${on ? 'הושג' : 'עוד לא הושג'}</span></li>`;
 }).join('')}</ul>
 ${saved.length ? `<div class="sech"><h2>רילס ששמרת</h2></div>${saved.map((r) => `<button class="rowlink" data-reelgo="${r.id}"><span>${r.title}</span>${CHEV}</button>`).join('')}` : ''}
 ${STORE.mem ? `<p class="flagline">${SV(FLAG.warn, 2.2)}הדפדפן הזה לא מאפשר שמירה. ההתקדמות תישמר רק עד שהדף ייסגר.</p>` : ''}
 <div class="setl">
  <div class="setr"><span>שפה</span><div class="seg2" role="radiogroup" aria-label="שפה">${[
    ['he', 'עברית'],
    ['en', 'English'],
  ]
    .map(
      ([k, t]) =>
        `<button role="radio" aria-checked="${(S.lang || 'he') === k}" data-lang="${k}" lang="${k}">${t}</button>`,
    )
    .join('')}</div></div>
  <div class="setr"><span>תצוגה</span><div class="seg2" role="radiogroup" aria-label="תצוגה">${[
    ['dark', 'כהה'],
    ['light', 'בהירה'],
  ]
    .map(
      ([k, t]) =>
        `<button role="radio" aria-checked="${(S.theme || 'dark') === k}" data-theme-set="${k}">${t}</button>`,
    )
    .join('')}</div></div>
  <button class="setr" role="switch" aria-checked="${!!S.big}" data-bigt="1"><span>טקסט גדול<small>לקריאה נוחה יותר</small></span><span class="sw" aria-hidden="true"></span></button>
 </div>
 <a class="rowlink" href="#a11y"><span>הצהרת נגישות</span>${CHEV}</a>
 <a class="rowlink" href="#privacy"><span>פרטיות ומקורות המידע</span>${CHEV}</a>
 ${backupHTML()}
 <button class="rowlink" data-reset="1" style="color:var(--bad)"><span>איפוס התקדמות</span></button>
 <p class="disc">נטו · גרסה 2.0 · התוכן נבדק לאחרונה בדצמבר 2026</p>`;
}
app.addEventListener('click', (e) => {
  const bt = e.target.closest('[data-bigt]');
  if (bt) {
    S.big = !S.big;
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
