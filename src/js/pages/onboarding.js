// Onboarding (age, status, interests).
/* ===== onboarding (3 steps) ===== */
let OB = { step: 0, age: '', st: [], ints: [] };
const AGEQ = [
  ['עד 17', 16, 12, 17],
  ['18–24', 22, 18, 24],
  ['25–34', 30, 25, 34],
  ['35–49', 42, 35, 49],
  ['50–64', 58, 50, 64],
  ['65+', 68, 65, 110],
];
// ruler under the age dial: 21 ticks centred on the chosen age (24 while none is chosen)
function obTicks() {
  const a = parseInt(OB.age, 10) || 24;
  let h = '';
  for (let i = -10; i <= 10; i++) h += `<i class="${i === 0 ? 'c' : (a + i) % 5 === 0 ? 'm' : ''}"></i>`;
  return h;
}
const obBands = () =>
  AGEQ.map(([t, a, lo, hi]) => {
    const v = parseInt(OB.age, 10);
    return `<button class="ageb" aria-pressed="${v >= lo && v <= hi}" data-obage="${a}"><bdi dir="${/^[0-9]/.test(t) ? 'ltr' : 'auto'}">${t}</bdi></button>`;
  }).join('');
function obPage() {
  document.body.classList.add('onb');
  const st = OB.step;
  const bars = [0, 1, 2].map((i) => `<i class="${i <= st ? 'on' : ''}"></i>`).join('');
  let body = '';
  if (st === 0)
    body = `<h1>בן או בת כמה את/ה?</h1><p>ככה נדע מה הכי רלוונטי לך עכשיו: תלוש ראשון, דירה או פנסיה.</p>
  <div class="agedial"><button class="ageadj" data-obstep="-1" aria-label="פחות">−</button>
   <label class="agev"><span class="sr">גיל</span><input id="obAge" class="obage" type="number" inputmode="numeric" min="12" max="110" placeholder="?" value="${esc(OB.age)}" aria-describedby="obErr"><span>שנים</span></label>
   <button class="ageadj" data-obstep="1" aria-label="יותר">+</button></div>
  <div class="ageticks" aria-hidden="true">${obTicks()}</div>
  <p class="err" id="obErr" role="alert"></p>
  <div class="agebands">${obBands()}</div>`;
  if (st === 1)
    body = `<h1>מה המצב שלך היום?</h1><p>אפשר לבחור כמה, למשל סטודנט/ית שגם עובד/ת כשכיר/ה.</p>
  <div role="group" aria-label="מצב תעסוקתי" style="display:grid;gap:10px">${STATUS.map(([k, t, s, c, ic]) => `<button class="opick" role="checkbox" aria-checked="${OB.st.includes(k)}" data-obst="${k}" style="--c:${c}"><span class="ic">${SV(ic)}</span><span style="flex:1"><b>${t}</b><span class="s">${s}</span></span><span class="ck" aria-hidden="true">${SV('M5 12l5 5 9-10', 3)}</span></button>`).join('')}</div>`;
  if (st === 2)
    body = `<h1>מה הכי מעניין אותך עכשיו?</h1><p>אפשר לבחור כמה. נתחיל משם.</p>
  <div class="ichips">${INTS.map(([t, c], i) => {
    const on = OB.ints.includes(i);
    return `<button class="ichip" style="--c:${c}" aria-pressed="${on}" data-obint="${i}">${SV(on ? 'M5 12l5 5 9-10' : 'M12 5v14M5 12h14', 2.4)}${t}</button>`;
  }).join('')}</div>`;
  app.innerHTML = `<section class="ob">
  <div class="obtop"><button class="bk" data-obback="1" aria-label="חזרה" style="visibility:${st ? 'visible' : 'hidden'}">${SV('M9 6l6 6-6 6', 2.2)}</button>
   <div class="obbars" role="progressbar" aria-label="שלב בהיכרות" aria-valuemin="1" aria-valuemax="3" aria-valuenow="${st + 1}">${bars}</div><span class="n">${st + 1}/3</span></div>
  <div class="obb">${st === 0 && !OB.edit ? `<div style="display:flex;align-items:center;gap:12px;margin-bottom:6px"><span class="wl">${LOGO}</span><b style="font-size:1.1rem">ברוכים הבאים לנטו</b></div><div class="oblang"><p class="slbl" id="obLang">שפה</p>${langPick('obLang')}</div>` : ''}${body}</div>
  <div class="obf"><button class="big-btn" data-obnext="1">${st < 2 ? 'המשך' : OB.edit ? 'שמירה' : 'בואו נתחיל'}</button>${OB.edit ? '' : `<button class="skip" data-obskip="1">${st < 2 ? 'דלג' : 'דלג, אראה את הכול'}</button>`}${st === 0 && !OB.edit ? '<button class="clsin" data-clsjoin="1">יש לי קוד כיתה</button>' : ''}<p class="obnote">נשמר רק במכשיר שלך. אפשר לשנות בכל רגע בפרופיל.</p></div>
 </section>`;
  logoMotion(app);
  if (st === 0)
    setTimeout(() => {
      const i = $('obAge');
      if (i && !OB.age) i.focus();
    }, 50);
}
function obFinish() {
  const a = parseInt(OB.age, 10);
  S.lang = LANG; // keep the language the onboarding was done in, even if the phone's language changes later
  S.age = a >= 12 && a <= 110 ? a : 0;
  // the day the age was entered, so it can grow with time (ageRoll in lib/age-profiles.js)
  if (S.age) S.ageAt = day();
  else delete S.ageAt;
  S.status = OB.st.length ? [...OB.st] : null;
  S.ints = OB.ints;
  S.ageSet = 1;
  S.hm = null;
  save();
  document.body.classList.remove('onb');
  const was = OB.edit;
  OB = { step: 0, age: '', st: [], ints: [] };
  if (was) {
    location.hash = 'profile';
    route();
  } else {
    location.hash = '';
    route();
  }
}
app.addEventListener('click', (e) => {
  const t = e.target;
  const ag = t.closest('[data-obage]');
  if (ag) {
    OB.age = ag.dataset.obage;
    obPage();
    focusBack(ag);
    return;
  }
  const adj = t.closest('[data-obstep]');
  if (adj) {
    const a = parseInt(OB.age, 10);
    OB.age = String(Math.max(12, Math.min(110, (a >= 12 ? a : 24) + +adj.dataset.obstep)));
    obPage();
    focusBack(adj);
    return;
  }
  const s = t.closest('[data-obst]');
  if (s) {
    const k = s.dataset.obst;
    OB.st = OB.st.includes(k) ? OB.st.filter((x) => x !== k) : [...OB.st, k];
    obPage();
    focusBack(s);
    return;
  }
  const it = t.closest('[data-obint]');
  if (it) {
    const i = +it.dataset.obint;
    OB.ints = OB.ints.includes(i) ? OB.ints.filter((x) => x !== i) : [...OB.ints, i];
    obPage();
    focusBack(it);
    return;
  }
  if (t.closest('[data-obback]')) {
    OB.step = Math.max(0, OB.step - 1);
    obPage();
    focusBack();
    return;
  }
  if (t.closest('[data-obskip]')) {
    if (OB.step < 2) {
      OB.step++;
      obPage();
      focusBack();
    } else obFinish();
    return;
  }
  if (t.closest('[data-obnext]')) {
    if (OB.step === 0) {
      const v = ($('obAge') || {}).value;
      if (v) {
        const a = parseInt(v, 10);
        if (!(a >= 12 && a <= 110)) {
          $('obErr').textContent = 'צריך גיל בין 12 ל-110';
          return;
        }
        OB.age = String(a);
      }
    }
    if (OB.step < 2) {
      OB.step++;
      obPage();
      focusBack();
    } else obFinish();
  }
});
app.addEventListener('input', (e) => {
  if (e.target.id !== 'obAge') return;
  OB.age = e.target.value;
  const tk = app.querySelector('.ageticks'),
    bd = app.querySelector('.agebands');
  if (tk) tk.innerHTML = obTicks();
  if (bd) bd.innerHTML = obBands();
});
app.addEventListener('keydown', (e) => {
  if (e.target.id === 'obAge' && e.key === 'Enter') {
    e.preventDefault();
    const b = app.querySelector('[data-obnext]');
    if (b) b.click();
  }
});
