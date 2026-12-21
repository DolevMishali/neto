// End-of-topic test in the regular app: one test per topic, after all its lessons; pass mark EXAM_PASS.
/* ===== topic test =====
   S.ut: {topic id: {best, last, tries, prev (question keys asked last time), weak (lesson ids), pass (date first passed or null)}}
   The test opens when every lesson of the topic that fits the user's age is done (examLs). A wrong answer is counted once (no second try inside
   the test) and goes to the spaced review like any lesson question. Not passed: the lessons to go over are shown,
   and a retake asks other questions first. Passing the first time earns EXAM_XP points. */
const EXAM_XP = 20;
const examRec = (t) => (S.ut && S.ut[t]) || null;
// the lessons a topic test covers: the ones that fit the user's age, and any other lesson already done
// (a lesson meant for another age never holds the test back)
const examLs = (t) => TOPICS[t].lessons.filter((l) => fitsAge(l, S.age) || S.done[l.id] != null);
// topics with at least two such lessons and four questions have a test
const examOk = (t) => TOPICS[t] && examLs(t).length > 1 && examPool(examLs(t)).length >= 4;
const examReady = (t) => examOk(t) && examLs(t).every((l) => S.done[l.id] != null);
// ready and not passed yet: the test is the next step in this topic
const examDue = (t) => examReady(t) && !(examRec(t) && examRec(t).pass);
function examLesson(t) {
  const T = TOPICS[t],
    pool = examPool(examLs(t)),
    r = examRec(t),
    qs = examPick(pool, r && r.prev, examSize(pool.length));
  return {
    id: 'utest-' + t,
    topic: t,
    i: 0,
    utest: t,
    exam: 1,
    name: 'מבחן סוף נושא: ' + T.name,
    min: Math.max(3, Math.ceil(qs.length / 2)),
    steps: [
      {
        t: 'c',
        tag: 'מבחן סוף נושא',
        h: 'מבחן על כל הנושא',
        b: `<p>${qs.length} שאלות מכל השיעורים בנושא. כל שאלה נבדקת בפעם הראשונה שעונים עליה. עוברים מ-${EXAM_PASS}%.</p>`,
      },
      ...qs,
    ],
  };
}
function examStart(t) {
  if (!examReady(t)) return;
  const l = examLesson(t);
  openLesson(l.id, l);
}
// end of a topic test, called by finish()
function examFinish() {
  const t = L.l.utest,
    qs = L.steps.filter((s) => s.t === 'q' && !s.retry),
    r = examScore(qs, L.firstWrong),
    first = r.pass && !(examRec(t) && examRec(t).pass);
  S.ut = S.ut || {};
  S.ut[t] = examRecord(examRec(t), qs, r, day());
  if (first) S.xp += EXAM_XP;
  trackDay();
  save(true);
  header();
  segDraw(1);
  lesson.classList.add('noTap');
  foot.className = 'lf';
  fb.innerHTML = '';
  buzz(r.pass ? [20, 40, 20, 40, 60] : 30);
  const weak = r.weak.map((id) => ALL.find((l) => l.id === id)).filter(Boolean);
  box.innerHTML = `<div class="done2">${r.pass ? confetti() : ''}<small>מבחן סוף נושא</small><h2>${TOPICS[t].name}</h2>
  <div class="clsres ${r.pass ? 'ok' : 'no'}"><b class="num">${r.score}%</b><span>${r.pass ? 'עברת את המבחן' : `עוד לא עברת. צריך ${EXAM_PASS}% כדי לעבור.`}</span></div>
  <div class="stats3"><div><b class="num" dir="ltr">${r.ok}/${r.n}</b><span>תשובות נכונות</span></div><div><b class="num">${EXAM_PASS}%</b><span>ציון מעבר</span></div><div><b class="num">${S.ut[t].tries}</b><span>ניסיונות</span></div></div>
  ${first ? `<ul class="wins"><li class="w-ach" style="--i:0">${SV('M5 12l5 5 9-10', 2.4)}+${EXAM_XP} נקודות על המבחן</li></ul>` : ''}
  ${!r.pass && weak.length ? `<h3 class="slbl">כדאי לחזור על</h3><ul class="clsweak">${weak.map((l) => `<li><button class="linkbtn" data-weak="${l.id}">${l.name}</button></li>`).join('')}</ul><p class="hint">השיעורים מחכים בדף הנושא. במבחן הבא יהיו קודם שאלות אחרות.</p>` : ''}</div>`;
  act.textContent = 'חזרה לנושא';
  act.disabled = false;
  L.phase = 'end';
  L.next = null;
  L.after = 'topic-' + t;
  // a long result (some languages) scrolls: keyboard users must be able to reach and scroll it
  $('lbody').tabIndex = 0;
}
// the test part of the topic page
function examHTML(t) {
  if (!examOk(t)) return '';
  const r = examRec(t),
    ready = examReady(t),
    n = examSize(examPool(examLs(t)).length),
    weak =
      r && !r.pass && r.weak && r.weak.length
        ? r.weak.map((id) => ALL.find((l) => l.id === id)).filter(Boolean)
        : [];
  return `<h2 class="lbl" id="utH">מבחן סוף נושא</h2>
  <p class="mut">${n} שאלות מכל השיעורים בנושא. עוברים מ-${EXAM_PASS}%. במבחן חוזר יש קודם שאלות שלא היו במבחן הקודם.</p>
  ${r ? `<div class="kv2"><span>הציון הכי טוב</span><b class="${r.best >= EXAM_PASS ? 'okc' : 'noc'}">${r.best}%</b></div><div class="kv2"><span>ניסיונות</span><b>${r.tries}</b></div>${r.pass ? `<div class="kv2"><span>מצב</span><b class="okc">עברת את המבחן</b></div>` : ''}` : ''}
  ${
    weak.length
      ? `<h3 class="slbl">כדאי לחזור על</h3><div class="lines">${weak
          .map(
            (l) =>
              `<button class="lrow" data-go="${l.id}"><span class="lt"><b>${l.name}</b><small>${l.min} דקות</small></span>${CHEV}</button>`,
          )
          .join('')}</div>`
      : ''
  }
  ${
    ready
      ? `<button class="big-btn" data-exam="${t}" style="margin-top:14px">${!r ? 'להתחיל את המבחן' : r.pass ? 'לעשות את המבחן שוב' : 'מבחן חוזר'}</button>`
      : `<button class="big-btn" disabled aria-describedby="utLock" style="margin-top:14px">להתחיל את המבחן</button><p class="hint" id="utLock">המבחן נפתח אחרי שמסיימים את כל ${examLs(t).length} השיעורים בנושא.</p>`
  }`;
}
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-exam]');
  if (b) examStart(b.dataset.exam);
});
// a weak lesson on the result screen opens straight away
box.addEventListener('click', (e) => {
  const b = e.target.closest('[data-weak]');
  if (b && L) openLesson(b.dataset.weak);
});
