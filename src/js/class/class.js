// Class mode: state, routing, the role picker and the student screens.
/* ===== class mode =====
   Settings -> "class mode" saves S.cls.mode = 'class' and reloads; route() then sends every hash here.
   S.cls: {mode, role: 'teacher' | 'student' | null, tu (teacher user name), demo,
           tc: {user: [class]}  (a class: {name, code, id, units, at, res: {nick: {unit: {done, score}}}}),
           st: {code, id, units, nick, done: {lesson id: score}, tests: {unit: {best, last, tries, prev, weak}}},
           fails, lock}
   Everything stays on this device. The teacher sees students' results through the result codes they show. */
const clsS = () => S.cls || (S.cls = {});
const clsOn = () => !!(S.cls && S.cls.mode === 'class');
const clsSt = () => (clsOn() && S.cls.role === 'student' && S.cls.st) || null;
const clsTeacher = () => clsOn() && S.cls.role === 'teacher';
// accounts added at run time (tests); see NETO.cls in boot.js
const CLS_EXTRA = [];
// lessons of the units this student's class has open
const clsLessons = (st) => (st ? st.units.flatMap((u) => (clsUnit(u) ? clsUnit(u).ls : [])) : []);
const clsLesson = (id) => ALL.find((l) => l.id === id);
// in class mode, every lesson of the class's units is open, in any order; a teacher can open all of them
function clsOpen(l) {
  if (!l) return false;
  if (clsTeacher()) return CLS_UNITS.some((u) => u.ls.includes(l.id));
  return clsLessons(clsSt()).includes(l.id);
}
// a lesson finished in class mode counts for the class too
function clsLessonDone(id, score) {
  const st = clsSt();
  if (!st || !clsLessons(st).includes(id)) return;
  st.done[id] = Math.max(score, st.done[id] || 0);
}
// next lesson of the same unit (null at the end of the unit)
function clsNext(l) {
  const st = clsSt(),
    u = st && st.units.map(clsUnit).find((x) => x && x.ls.includes(l.id));
  if (!u) return null;
  const nx = u.ls.slice(u.ls.indexOf(l.id) + 1).find((id) => st.done[id] == null);
  return nx ? clsLesson(nx) : null;
}
// back to the class-mode home screen: change the hash (hashchange redraws) or redraw when already there
function clsHome() {
  if (location.hash && location.hash !== '#') location.hash = '';
  else route();
}
const clsDone = (st, u) => u.ls.filter((id) => st.done[id] != null).length;
const clsPct = (st, u) => Math.round((100 * clsDone(st, u)) / u.ls.length);
const clsRes = (st, u) => {
  const t = st.tests[u.id];
  return resultCode(st.id, u.id, clsDone(st, u), t ? t.best : null);
};

/* --- page frame --- */
function clsTop() {
  return `<div class="topbar"><span class="brand">${LOGO}<span aria-hidden="true">${BRAND()}</span><span class="clsb">כיתה</span></span>
  <button class="smallbtn" data-clsexit="1">יציאה ממצב כיתה</button></div>`;
}
function classRoute(h) {
  document.body.classList.add('clsm');
  document.body.classList.remove('onb', 'reelm', 'clsboard');
  const c = S.cls,
    P = {
      'cls-join': clsJoinPage,
      'cls-login': clsLoginPage,
      'cls-admin': clsAdminPage,
      a11y: a11yPage,
      privacy: privacyPage,
    };
  if (P[h]) P[h]();
  else if (clsTeacher() && h === 'cls-new') clsNewPage();
  else if (clsTeacher() && /^cls-c\d+$/.test(h)) clsClassPage(+h.slice(5));
  else if (clsTeacher() && /^cls-b\d+$/.test(h)) clsBoardPage(+h.slice(5));
  else if (clsSt() && h.startsWith('cls-u-') && clsSt().units.includes(h.slice(6))) clsUnitPage(h.slice(6));
  else if (clsTeacher()) clsTeacherHome();
  else if (clsSt()) clsStudentHome();
  else clsPick(c);
  window.scrollTo(0, 0);
  logoMotion(app, 0);
  enter();
}
// who is here: student, teacher, or the teacher demo
function clsPick() {
  app.innerHTML = `${clsTop()}
 <div class="ph"><div><small>מצב כיתה</small><h1 id="clsH">מי נכנס?</h1></div></div>
 <div class="clsdoors" data-clsrole="1">
 ${noteHTML({ tag: 'a', attrs: 'href="#cls-join"', cat: 'teen', k1: 'לתלמידים', k2: 'קוד וכינוי', title: 'אני תלמיד/ה', sub: 'נכנסים עם הקוד שקיבלתם בכיתה. בלי הרשמה, בלי שם ובלי טלפון.' })}
 ${noteHTML({ tag: 'a', attrs: 'href="#cls-login"', cat: 'work', k1: 'למורים', k2: 'חשבון מראש', title: 'אני מורה', sub: 'כניסה עם שם משתמש וסיסמה, פתיחת כיתה וקוד לתלמידים.' })}
 </div>
 <div class="lines">${lrow('data-clsdemo="1"', 'M3 5h18v12H3zM8 21h8M12 17v4', '', 'הדגמה למורים', 'כיתה לדוגמה עם תוצאות לדוגמה, בלי חשבון')}</div>
 <p class="privl">${IC.lock}<span>הכול נשמר רק במכשיר הזה. אין שרת, ושום דבר לא נשלח. <a href="#privacy">פרטיות</a></span></p>`;
}

/* --- student --- */
function clsJoinPage() {
  const st = S.cls && S.cls.st;
  app.innerHTML = `${clsTop()}${backBtn('', 'מצב כיתה')}
 <div class="ph" style="padding-top:8px"><div><h1>כניסה לכיתה</h1><p>בלי הרשמה, בלי מייל ובלי טלפון.</p></div></div>
 <form class="tbox" id="clsJoin" novalidate>
  <label class="fld"><span>קוד הכיתה</span><input id="clsJC" class="codein" dir="ltr" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH" value="${st ? clsShow(st.code) : ''}" aria-describedby="clsJErr"></label>
  <label class="fld"><span>כינוי</span><input id="clsJN" maxlength="20" autocomplete="off" value="${st ? esc(st.nick) : ''}" aria-describedby="clsJHint clsJErr"><small id="clsJHint">זה מה שהמורה יראה. עדיף לא לכתוב שם מלא.</small></label>
  <p class="err" id="clsJErr" role="alert"></p>
  <button class="big-btn">כניסה לכיתה</button>
 </form>`;
}
function clsJoin() {
  const c = clsNorm($('clsJC').value),
    n = $('clsJN').value.trim().slice(0, 20),
    er = $('clsJErr'),
    k = readClassCode(c);
  if (!k) {
    er.textContent = 'הקוד לא נכון. בדקו שוב את 8 התווים.';
    $('clsJC').focus();
    return;
  }
  if (!n) {
    er.textContent = 'צריך כינוי.';
    $('clsJN').focus();
    return;
  }
  const s = clsS(),
    old = s.st && s.st.code === c ? s.st : null;
  s.st = {
    code: c,
    id: k.id,
    units: k.units,
    nick: n,
    done: old ? old.done : {},
    tests: old ? old.tests : {},
  };
  s.role = 'student';
  save(true);
  location.hash = '';
}
function clsStudentHome() {
  const st = clsSt(),
    us = st.units.map(clsUnit).filter(Boolean);
  app.innerHTML = `${clsTop()}
 <div class="ph"><div><small>קוד כיתה <bdi dir="ltr">${clsShow(st.code)}</bdi></small><h1>היי, ${esc(st.nick)}</h1></div></div>
 ${us
   .map((u) => {
     const t = st.tests[u.id];
     return noteHTML({
       tag: 'a',
       attrs: `href="#cls-u-${u.id}"`,
       cat: u.cat,
       k1: 'יחידה',
       k2: `${clsDone(st, u)}/${u.ls.length}`,
       title: u.name,
       sub: t ? `מבחן: ${t.best}% · ${t.best >= CLS_PASS ? 'עברת' : 'עוד לא עברת'}` : u.sub,
       val: clsPct(st, u),
       unit: '%',
     });
   })
   .join('')}
 <h2 class="lbl">קודי תוצאה למורה</h2>
 <p class="mut">בסוף היחידה מראים את הקוד למורה. הקוד מתעדכן כשמתקדמים.</p>
 <div class="lines">${us.map((u) => `<div class="rcrow"><span class="lt"><b>${u.name}</b><small>${clsDone(st, u)}/${u.ls.length} שיעורים</small></span><b class="num rcv" dir="ltr">${clsShow(clsRes(st, u))}</b></div>`).join('')}</div>
 <button class="rowlink" data-clsleave="1" style="color:var(--bad);margin-top:18px"><span>יציאה מהכיתה</span></button>`;
}
function clsUnitPage(id) {
  const st = clsSt(),
    u = clsUnit(id),
    t = st.tests[id],
    d = clsDone(st, u);
  app.innerHTML = `${clsTop()}${backBtn('', 'הכיתה שלי')}
 ${noteHTML({ cat: u.cat, cls: 'hero', h: 'h1', k1: 'יחידה', k2: `${d}/${u.ls.length}`, title: u.name, sub: u.sub, val: clsPct(st, u), unit: '%' })}
 <h2 class="lbl">שיעורים</h2>
 <div class="lines">${u.ls
   .map(clsLesson)
   .filter(Boolean)
   .map((l, i) => {
     const sc = st.done[l.id];
     return `<button class="lrow" data-go="${l.id}"><span class="tile${sc != null ? ' g' : ''}">${sc != null ? SV('M5 12l5 5 9-10', 2.6) : `<b class="num">${i + 1}</b>`}</span><span class="lt"><b>${l.name}</b><small>${TOPICS[l.topic].name} · ${l.min} דק׳${sc != null ? ` · ${sc}%` : ''}</small></span>${CHEV}</button>`;
   })
   .join('')}</div>
 <h2 class="lbl">מבחן יחידה</h2>
 <p class="mut">${CLS_TESTQ} שאלות מכל שיעורי היחידה. עוברים מ-${CLS_PASS}%. בכל ניסיון השאלות מתחלפות.</p>
 ${t ? `<div class="kv2"><span>הציון הכי טוב</span><b class="${t.best >= CLS_PASS ? 'okc' : 'noc'}">${t.best}%</b></div><div class="kv2"><span>ניסיונות</span><b>${t.tries}</b></div>` : ''}
 ${
   t && t.last < CLS_PASS && t.weak && t.weak.length
     ? `<h3 class="slbl">כדאי לחזור על</h3><div class="lines">${t.weak
         .map(clsLesson)
         .filter(Boolean)
         .map(
           (l) =>
             `<button class="lrow" data-go="${l.id}"><span class="lt"><b>${l.name}</b></span>${CHEV}</button>`,
         )
         .join('')}</div>`
     : ''
 }
 <button class="big-btn" data-clstest="${id}" style="margin-top:14px">${t ? 'מבחן נוסף' : 'להתחיל את המבחן'}</button>
 <div class="rcode"><small>קוד התוצאה ליחידה</small><b class="num" dir="ltr">${clsShow(clsRes(st, u))}</b><span>מראים את הקוד למורה.</span></div>`;
}
// the unit test: questions from every lesson of the unit, other questions than last time when there are enough
function clsTestLesson(id) {
  const st = clsSt(),
    u = clsUnit(id),
    prev = new Set((st.tests[id] && st.tests[id].prev) || []);
  const all = u.ls
    .map(clsLesson)
    .filter(Boolean)
    .flatMap((l) => l.steps.map((s, i) => (s.t === 'q' ? { ...s, _k: l.id + ':' + i, _lid: l.id } : null)))
    .filter(Boolean);
  const mix = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const fresh = mix(all.filter((s) => !prev.has(s._k))),
    old = mix(all.filter((s) => prev.has(s._k))),
    qs = [...fresh, ...old].slice(0, CLS_TESTQ);
  return {
    id: 'ctest-' + id,
    topic: 'ctest',
    i: 0,
    ctest: id,
    name: 'מבחן: ' + u.name,
    min: 5,
    steps: [
      {
        t: 'c',
        tag: 'מבחן יחידה',
        h: 'מבחן על כל היחידה',
        b: `<p>${qs.length} שאלות. כל שאלה נבדקת בפעם הראשונה שעונים עליה. עוברים מ-${CLS_PASS}%.</p>`,
      },
      ...qs,
    ],
  };
}
function clsStartTest(id) {
  const l = clsTestLesson(id),
    u = clsUnit(id);
  TOPICS.ctest = { name: 'מבחן יחידה', cat: { c: noteOf(u.cat).n, name: '' }, lessons: [l] };
  openLesson(l.id, l);
}
// end of a unit test, called by finish(): score, pass or not, lessons to go over, the result code
function clsTestFinish() {
  const st = clsSt(),
    id = L.l.ctest,
    u = clsUnit(id),
    qs = L.steps.filter((s) => s.t === 'q' && !s.retry),
    ok = qs.filter((s) => !L.firstWrong.has(s.q)).length,
    score = qs.length ? Math.round((100 * ok) / qs.length) : 0,
    pass = score >= CLS_PASS,
    weak = [...new Set(qs.filter((s) => L.firstWrong.has(s.q)).map((s) => s._lid))];
  if (st) {
    const t = st.tests[id] || { best: 0, tries: 0 };
    st.tests[id] = {
      best: Math.max(t.best, score),
      last: score,
      tries: t.tries + 1,
      prev: qs.map((s) => s._k),
      weak,
    };
  }
  trackDay();
  save(true);
  segDraw(1);
  lesson.classList.add('noTap');
  foot.className = 'lf';
  fb.innerHTML = '';
  buzz(pass ? [20, 40, 20, 40, 60] : 30);
  box.innerHTML = `<div class="done2">${pass ? confetti() : ''}<small>מבחן יחידה</small><h2>${u.name}</h2>
  <div class="clsres ${pass ? 'ok' : 'no'}"><b class="num">${score}%</b><span>${pass ? 'עברת את המבחן' : `עוד לא עברת. צריך ${CLS_PASS}% כדי לעבור.`}</span></div>
  <div class="stats3"><div><b class="num" dir="ltr">${ok}/${qs.length}</b><span>תשובות נכונות</span></div><div><b class="num">${CLS_PASS}%</b><span>ציון מעבר</span></div><div><b class="num">${st ? st.tests[id].tries : 1}</b><span>ניסיונות</span></div></div>
  ${!pass && weak.length ? `<h3 class="slbl">כדאי לחזור על</h3><ul class="clsweak">${weak.map((w) => `<li>${clsLesson(w).name}</li>`).join('')}</ul><p class="hint">במבחן הבא יהיו שאלות אחרות.</p>` : ''}
  ${st ? `<div class="rcode"><small>קוד התוצאה למורה</small><b class="num" dir="ltr">${clsShow(clsRes(st, u))}</b><button class="linkbtn" data-clscopy="${clsShow(clsRes(st, u))}">העתקה</button></div>` : ''}</div>`;
  act.textContent = 'חזרה ליחידה';
  act.disabled = false;
  L.phase = 'end';
  L.next = null;
}

/* --- clicks and forms --- */
app.addEventListener('click', (e) => {
  if (e.target.closest('[data-clsmode]'))
    return sheet({
      title: 'לעבור למצב כיתה?',
      ok: 'מעבר למצב כיתה',
      body: '<p>מצב כיתה הוא למורים ולתלמידים בשיעור. המורה פותח/ת כיתה ומקבל/ת קוד, והתלמידים נכנסים איתו.</p><p>נטו תיטען מחדש. ההתקדמות האישית שלך נשמרת.</p>',
      onOk: () => {
        clsS().mode = 'class';
        save(true);
        location.hash = '';
        location.reload();
      },
    });
  if (e.target.closest('[data-clsexit]'))
    return sheet({
      title: 'לצאת ממצב כיתה?',
      ok: 'כן, לצאת',
      body: '<p>נטו תיטען מחדש במצב הרגיל. הכיתות, הכינוי וההתקדמות בכיתה נשארים במכשיר.</p>',
      onOk: () => {
        clsS().mode = null;
        save(true);
        location.hash = '';
        location.reload();
      },
    });
  if (e.target.closest('[data-clsleave]'))
    return sheet({
      title: 'לצאת מהכיתה?',
      danger: true,
      ok: 'כן, לצאת',
      body: '<p>ההתקדמות בכיתה תימחק מהמכשיר הזה. כדאי להראות קודם למורה את קודי התוצאה.</p>',
      onOk: () => {
        const s = clsS();
        s.st = null;
        s.role = null;
        save(true);
        clsHome();
      },
    });
  const t = e.target.closest('[data-clstest]');
  if (t) return clsStartTest(t.dataset.clstest);
});
app.addEventListener('submit', (e) => {
  if (e.target.id === 'clsJoin') {
    e.preventDefault();
    clsJoin();
  }
});
app.addEventListener('input', (e) => {
  const i = e.target.closest('.codein');
  if (!i) return;
  const c = clsNorm(i.value).slice(0, 8),
    v = c.length > 4 ? clsShow(c) : c;
  if (i.value !== v) i.value = v;
});
