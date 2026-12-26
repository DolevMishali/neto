// Mastery, spaced review, why a lesson is suggested.
/* ===== learning engine (rule-based, no AI): mastery, spaced review, why a lesson is suggested ===== */
const addDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return day(d);
};
// mastery 0-100: average best score over the topic's lessons, minus 5 per question still waiting for review
function mastery(t) {
  const ls = topicLs(t),
    avg = ls.reduce((a, l) => a + (+S.done[l.id] || 0), 0) / ls.length;
  const open = Object.keys(S.miss || {}).filter((k) => k.startsWith(t + '-')).length;
  return Math.max(0, Math.round(avg - open * 5));
}
// the lessons the counts on screen go by: the ones for this user, or all of them in a topic for another age
function topicLs(t) {
  const ls = ageLs(t, S.age, S.done);
  return ls.length ? ls : TOPICS[t].lessons;
}
// where a lesson stands in its topic: {i: 1 and up, n}. A lesson for another age, or a class lesson, counts
// among all the topic's lessons.
function lessonPos(l) {
  const my = clsOn() ? [] : topicLs(l.topic),
    ls = my.includes(l) ? my : TOPICS[l.topic].lessons;
  return { i: ls.indexOf(l) + 1, n: ls.length };
}
// spaced review in two boxes: a wrong answer is due today; one correct review moves it 3 days out; a second removes it
function missAdd(k, later) {
  S.miss[k] = 1;
  S.mdue = S.mdue || {};
  S.mdue[k] = later ? addDays(1) : day();
}
function missDrop(k) {
  delete S.miss[k];
  if (S.mdue) delete S.mdue[k];
}
function missPass(k) {
  const b = (+S.miss[k] || 1) + 1;
  if (b > 2) return missDrop(k);
  S.miss[k] = b;
  S.mdue = S.mdue || {};
  S.mdue[k] = addDays(3);
}
const dueKeys = () => {
  const t = day(),
    D = S.mdue || {};
  return Object.keys(S.miss || {}).filter((k) => !D[k] || D[k] <= t);
};
// the reason shown next to a suggestion, in the same order recTopics() ranks: interests, status, age, default
function whyTopic(t) {
  const i = (S.ints || []).find((i) => INTS[i] && INTS[i][2].includes(t));
  if (i != null) return 'כי בחרת: ' + INTS[i][0];
  const st = STATUS.find((x) => stList().includes(x[0]) && x[5].includes(t));
  if (st) return 'מתאים למצב שלך: ' + st[1];
  const p = ageP();
  if (p && p.topics.includes(t)) return 'מתאים לגיל ' + p.label;
  return (S.ints || []).length || stList().length || S.age ? 'הבא בתור' : 'נקודת פתיחה טובה';
}

function cat(id) {
  const c = CATS.find((x) => x.id === id);
  if (!c) return home();
  const gi = c.groups ? (c.groups[S.hm] ? S.hm : ageP()?.hm || 0) : 0,
    all = sortByAge(c.groups ? c.groups[gi][1] : c.topics),
    list = all.filter(tFits),
    hid = all.length - list.length;
  app.innerHTML = `${backBtn('learn', 'ללמוד')}
  ${noteHTML({ cat: c.id, h: 'h1', title: c.name, sub: c.sub, val: c.topics.filter(tFits).length, unit: 'נושאים', k1: 'תחום', k2: `תחום ${CATS.indexOf(c) + 1} מתוך ${CATS.length}` })}
  ${c.groups ? `<div class="segc big" role="tablist" aria-label="מצב הדיור שלך">${c.groups.map((g, i) => `<button role="tab" aria-selected="${i === gi}" aria-checked="${i === gi}" data-hm="${i}">${g[0]}</button>`).join('')}</div>` : ''}
  ${c.tool === 'invest' ? `<a class="tool wide" href="#tool-invest" style="--c:var(--save)"><i>${IC.calc}</i><b>מחשבון: במה לחסוך?</b><span>השוואה לימודית של סוגי חיסכון לפי טווח זמן</span></a>` : ''}
  <div class="topics">${list
    .map((t, i) => {
      const T = TOPICS[t],
        n = AGEALL ? T.lessons.length : topicLs(t).length,
        d = topicDone(t);
      return `
    <button class="topic" style="--c:${c.c};--n:${noteOf(c.id).n}" data-href="topic-${t}">
      <span class="dot" aria-hidden="true">${i + 1}</span>
      <span><b>${T.name}</b><span>${T.desc} · ${n} ${n > 1 ? 'שיעורים' : 'שיעור'}${examRec(t) && examRec(t).pass ? ' · עברת את המבחן' : ''}</span></span>
      <span class="pct">${d}/${n}</span>
    </button>`;
    })
    .join('')}</div>
  ${ageLine(hid, 'נושא אחד בתחום הזה מתאים לגיל אחר ולא מוצג.', '{n} נושאים בתחום הזה מתאימים לגיל אחר ולא מוצגים.')}`;
}
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-hm]');
  if (!b) return;
  S.hm = +b.dataset.hm;
  save();
  cat('home');
});

const TL2 = {
  refund: ['כלי: מגיע לי החזר מס?', '6 שאלות, 2 דקות'],
  mortgage: ['כלי: מחשבון משכנתא', 'כמה אפשר לקחת, ומה ההחזר'],
  budget: ['כלי: תקציב חודשי', 'הכנסות מול הוצאות'],
  rights: ['כלי: מה מגיע לי?', 'זכויות לפי מה שקרה לך'],
};
function topic(t) {
  const T = TOPICS[t];
  if (!T) return home();
  const c = T.cat,
    ti = c.topics.indexOf(t) + 1;
  const cur =
    T.lessons.find((l) => S.done[l.id] == null && fitsAge(l, S.age) && isOpen(l)) ||
    T.lessons.find((l) => S.done[l.id] == null);
  const ms = topicDone(t) ? mastery(t) : null;
  app.innerHTML = fillRates(`<button class="back" data-href="cat-${c.id}">${BK} ${c.name}</button>
  ${noteHTML({ cat: c.id, h: 'h1', title: T.name, sub: T.desc, val: `${topicDone(t)}/${topicLs(t).length}`, k1: c.name, k2: `נושא ${ti} מתוך ${c.topics.length}` })}
  ${ms != null ? `<div class="mast" style="--c:${c.c}"><div class="t1"><b>שליטה בנושא</b><b dir="ltr"><span data-count="${ms}" data-suf="%">0%</span></b></div><span class="pbar" role="progressbar" aria-label="שליטה בנושא" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${ms}"><i style="width:${ms}%"></i></span><small>לפי הציון הטוב ביותר בכל שיעור, פחות 5 על כל שאלה שמחכה לחזרה</small></div>` : ''}
  ${T.tool === 'slip' ? `<a class="tool wide" href="#tool-slip" style="--c:var(--work)"><i>${IC.up}</i><b>יש לך תלוש? נעבור עליו יחד</b><span>מעלים או מזינים מספרים ומקבלים בדיקה</span></a>` : T.tool === 'jobq' ? `<a class="tool wide" href="#tool-jobq" style="--c:var(--home)"><i>${IC.list}</i><b>רשימת שאלות למעסיק</b><span>10 שאלות לשאול לפני שחותמים</span></a>` : T.tool && TL2[T.tool] ? `<a class="feat" href="#tool-${T.tool}"><span class="fi">${SV(TI[T.tool], 2.2)}</span><span style="flex:1"><b>${TL2[T.tool][0]}</b><span>${TL2[T.tool][1]}</span></span>${CHEV}</a>` : T.tool === 'retire' ? `<a class="tool wide" href="#tool-retire" style="--c:var(--save)"><i>${IC.calc}</i><b>מחשבון פרישה: מתי לצאת לפנסיה?</b><span>גיל מול קצבה, קצבת אזרח ותיק, והמלצה לפי המספרים שלך</span></a>` : ''}
  ${t === 'scams' ? `<a class="feat" href="#tool-scam"><span class="fi">${SV(TI.scam, 2.2)}</span><span style="flex:1"><b>כלי: בדיקת הודעה חשודה</b><span>מדביקים הודעה ורואים סימני אזהרה</span></span>${CHEV}</a>` : ''}
  ${t === 'compound' || t === 'tax' ? `<a class="feat" href="#tool-${t}"><span class="fi">${SV(TI[t], 2.2)}</span><span style="flex:1"><b>${t === 'tax' ? 'כלי: מדרגות מס הכנסה' : 'כלי: ריבית דריבית'}</b><span>${t === 'tax' ? 'מזיזים את השכר ורואים כמה מס על כל מדרגה' : 'מזיזים סליידרים ורואים את החיסכון גדל'}</span></span>${CHEV}</a>` : ''}
  <h2 class="lbl">השיעורים</h2>
  <div class="path">${T.lessons
    .map((l, i) => {
      const done = S.done[l.id] != null,
        open = isOpen(l);
      const cls = !open ? 'lock' : l === cur ? 'cur' : '';
      return `<button class="node ${cls}${done ? ' dn' : ''}" style="--c:${c.c}" ${open ? `data-go="${l.id}"` : 'aria-disabled="true"'}>
      <span class="c" aria-hidden="true">${done ? '✓' : !open ? '<svg width="26" height="26" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>' : i + 1}</span><span class="nt2"><b>${l.name}</b><span>${l.min} דקות${done ? ' · ' + S.done[l.id] + '%' : !open ? ' · נפתח אחרי השיעור הקודם' : ''}${fitsAge(l, S.age) ? '' : l.age[1] >= 99 ? ` · מגיל ${l.age[0]}` : ` · לגיל ${l.age[0]} עד ${l.age[1]}`}</span></span>${l === cur && open ? '<span class="startp" aria-hidden="true">להתחיל</span>' : ''}</button>`;
    })
    .join('')}</div>
  ${examHTML(t)}
  ${T.kz.length ? `<div class="kz"><h2>להעמיק: מה מגיע לי לפי כל זכות</h2>${T.kz.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n} ${FW}</a>`).join('')}</div>` : ''}
  <p class="disc">מידע כללי, נכון ל{{V}}. לא ייעוץ.</p>`);
}
