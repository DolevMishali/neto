// Lesson player: steps, answers, finish screen, keyboard and swipe.
/* lesson player */
let L = null;
const lesson = $('lesson'),
  box = $('stepBox'),
  foot = $('foot'),
  fb = $('fb'),
  act = $('act');
/* ===== lesson player v2 ===== */
const segs = $('segs');
function segDraw(frac) {
  if (!L) return;
  const n = L.steps.length,
    cur = Math.floor(frac * n);
  segs.innerHTML = Array.from(
    { length: n },
    (_, i) =>
      `<i class="${i < cur ? 'd' : i === cur ? 'c' : ''}" style="${i === cur ? `--f:${Math.round((frac * n - cur) * 100)}%` : ''}"></i>`,
  ).join('');
  segs.setAttribute('aria-valuenow', Math.round(frac * 100));
  $('progI').style.width = Math.round(frac * 100) + '%';
}
const buzz = (p) => {
  try {
    if (navigator.vibrate && !matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(p);
  } catch (e) {}
};
function lessonNav(d) {
  if (!L || L.phase === 'end') return;
  const s = L.steps[L.i];
  if (!s || (s.t !== 'c' && s.t !== 'tour')) return;
  if (d > 0) return check();
  if (s.t === 'tour') {
    if (L.k > 0) {
      stopPlay();
      L.k--;
      tourShow();
    }
    return;
  }
  if (L.i > 0 && L.steps[L.i - 1].t === 'c') {
    L.i--;
    step();
  }
}
$('tapNext').addEventListener('click', () => lessonNav(1));
$('tapPrev').addEventListener('click', () => lessonNav(-1));
(function () {
  let x0 = null,
    y0 = null;
  const lb = $('lbody');
  lb.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0];
      x0 = t.clientX;
      y0 = t.clientY;
    },
    { passive: true },
  );
  lb.addEventListener(
    'touchend',
    (e) => {
      if (x0 == null) return;
      const t = e.changedTouches[0],
        dx = t.clientX - x0,
        dy = t.clientY - y0;
      x0 = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const rtl = document.documentElement.dir === 'rtl';
      lessonNav(dx < 0 === rtl ? 1 : -1);
    },
    { passive: true },
  );
})();
$('askL').addEventListener('click', (e) => {
  if (!L) return;
  const s = L.steps[L.i];
  let k = 'card';
  if (s.t === 'tour') k = 'tour';
  else if (s.t === 'q') k = L.phase === 'fb' ? 'q' : null;
  if (!k || L.phase === 'end') {
    openChat(null, { title: L.l.name, text: 'שיעור: ' + L.l.name + ' (' + TOPICS[L.l.topic].name + ')' });
    return;
  }
  const f = document.createElement('button');
  f.dataset.askctx = k;
  f.hidden = true;
  lesson.appendChild(f);
  f.click();
  f.remove();
});
const TOOLFOR = {
  payslip: 'slip',
  tax: 'refund',
  yearly: 'refund',
  budget: 'budget',
  mortgage: 'mortgage',
  buyproc: 'mortgage',
  buy: 'mortgage',
  pension: 'retire',
  compound: 'invest',
  gemel: 'invest',
  kaspit: 'invest',
  kolzchut: 'rights',
  lifeev: 'rights',
  newjob: 'jobq',
  leaving: 'rights',
};
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return '';
  const C = ['var(--xp)', 'var(--save)', 'var(--work)', 'var(--home)', 'var(--rights)', 'var(--daily)'];
  let h = '';
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2,
      r = 90 + Math.random() * 120;
    h += `<i style="background:${C[i % 6]};--dx:${Math.round(Math.cos(a) * r)}px;--dy:${Math.round(Math.sin(a) * r - 60)}px;--r:${Math.round(Math.random() * 540)}deg;animation-delay:${Math.round(Math.random() * 120)}ms"></i>`;
  }
  return `<div class="conf" aria-hidden="true">${h}</div>`;
}
function trackDay() {
  const t = day();
  S.days = S.days || [];
  if (!S.days.includes(t)) {
    S.days.push(t);
    S.days = S.days.slice(-30);
  }
}

const STOPS = [
  [
    'who',
    'פרטי המעסיק והעובד',
    'בדקו שהשם ומספר הזהות נכונים. תאריך תחילת העבודה חשוב: לפיו נקבעים הוותק, ימי החופשה והפיצויים.',
  ],
  [
    'status',
    'נקודות זיכוי והיקף משרה',
    'מספר נקודות הזיכוי מגיע מטופס 101 שמילאתם, וכל נקודה מורידה 242 ₪ מהמס בחודש. היקף המשרה והשעות צריכים להתאים למה שעבדתם בפועל.',
  ],
  [
    'pay',
    'תשלומים',
    'כל מה שהרווחתם החודש: שכר יסוד, שעות נוספות (125% על השעתיים הראשונות ביום, 150% אחריהן) ודמי נסיעות. חסרה שעה נוספת? כאן תגלו.',
  ],
  [
    'gross',
    'ברוטו',
    'סכום כל התשלומים לפני ניכויים. זה המספר שמדברים עליו בראיון עבודה, אבל הוא לא מה שנכנס לבנק.',
  ],
  [
    'must',
    'ניכויי חובה',
    'כסף שחובה לשלם: מס הכנסה (לפי מדרגות, אחרי נקודות הזיכוי), ביטוח לאומי ומס בריאות. בזכותם מגיעים דמי אבטלה, דמי לידה וסל הבריאות.',
  ],
  [
    'save',
    'ניכויים לחיסכון שלך',
    'יורדים מהשכר אבל נשארים שלכם: 6% לפנסיה ו-2.5% לקרן השתלמות (אם יש). הכסף נצבר בקרן על שמכם.',
  ],
  [
    'emp',
    'הפרשות המעסיק',
    'המעסיק מוסיף מכיסו לחיסכון שלכם: 6.5% לפנסיה, 6% לפיצויים ו-7.5% להשתלמות. הסכומים לא יורדים מהנטו. כאן רק רואים שהם הופרשו.',
  ],
  [
    'bal',
    'יתרות חופשה ומחלה',
    'כמה ימים צברתם. ימי חופשה שלא נוצלו משולמים בסיום העבודה (פדיון חופשה). ימי מחלה בדרך כלל לא נפדים בכסף, אבל מגינים עליכם כשאתם חולים.',
  ],
  [
    'net',
    'נטו לתשלום',
    'ברוטו פחות כל הניכויים: הסכום שנכנס לחשבון הבנק. אם בבנק נכנס סכום אחר, משהו לא תקין.',
  ],
];
const ln = (a, b) => `<div class="ln"><span>${a}</span><span>${b}</span></div>`;
function slipDoc(tour) {
  const sec = (k, h, body, cls = '') =>
    `<div class="sec ${cls}" data-s="${k}"${tour ? ` role="button" tabindex="0" aria-label="${STOPS.find((x) => x[0] === k)[1]}"` : ''}>${h ? `<h4>${h}</h4>` : ''}${body}</div>`;
  return `<div class="doc${tour ? ' tour' : ''}" id="${tour ? 'tourDoc' : ''}"><div class="dh"><b>תלוש שכר · נובמבר 2026</b><span>תלוש לדוגמה</span></div>
  ${sec('who', 'פרטים', `<div class="kv">${ln('מעסיק', 'חברה לדוגמה בע"מ')}${ln('תיק ניכויים', '900000000')}${ln('עובד', 'ישראל ישראלי')}${ln('מספר זהות', '000000000')}${ln('תחילת עבודה', '01/03/2024')}${ln('ותק', '2 שנים, 8 חודשים')}</div>`)}
  ${sec('status', '', `<div class="kv">${ln('מצב משפחתי', 'רווק')}${ln('נקודות זיכוי', '2.25')}${ln('היקף משרה', '100%')}${ln('שעות החודש', '182')}</div>`)}
  ${sec('pay', 'תשלומים', ln('שכר יסוד', '9,000.00') + ln('שעות נוספות 125% (6 ש׳)', '370.88') + ln('דמי נסיעות', '450.00'))}
  ${sec('gross', '', ln('סה"כ ברוטו', '9,820.88'), 'tot')}
  ${sec('must', 'ניכויי חובה', ln('מס הכנסה', '361.00') + ln('ביטוח לאומי', '195.00') + ln('מס בריאות', '347.00'))}
  ${sec('save', 'ניכויים לחיסכון', ln('קרן פנסיה, עובד 6%', '540.00') + ln('קרן השתלמות, עובד 2.5%', '225.00'))}
  ${sec('emp', 'הפרשות מעסיק (לא יורדות מהשכר)', ln('פנסיה, תגמולי מעסיק 6.5%', '585.00') + ln('פיצויים 6%', '540.00') + ln('קרן השתלמות, מעסיק 7.5%', '675.00'))}
  ${sec('bal', 'יתרות', `<div class="kv">${ln('חופשה', '14.5 ימים')}${ln('מחלה', '22 ימים')}</div>`)}
  ${sec('net', '', ln('סה"כ ניכויים', '1,668.00') + `<div class="netl">${ln('נטו לתשלום', '8,152.88 ₪')}</div>`, 'tot')}
  </div><p class="note-s">תלוש לדוגמה. השמות והמספרים להמחשה בלבד.</p>`;
}
function cmpHTML() {
  const r = [
    ['קרן כספית', 'תוך יום עסקים בערך', 'כסף לטווח קצר, קרן חירום'],
    ['פיקדון בנקאי', 'בסוף התקופה', 'מי שרוצה ריבית ידועה מראש'],
    ['גמל להשקעה', 'בכל זמן', 'חיסכון ארוך וגמיש'],
    ['קרן השתלמות', 'אחרי 6 שנים', 'שכירים שהמעסיק מפריש להם'],
  ];
  return `<table class="cmp"><thead><tr><th>מוצר</th><th>מתי הכסף זמין</th><th>מתאים ל</th></tr></thead><tbody>${r.map((x) => `<tr>${x.map((v, i) => (i ? `<td>${v}</td>` : `<td><b>${v}</b></td>`)).join('')}</tr>`).join('')}</tbody></table>`;
}

function openLesson(id, obj) {
  const l = obj || ALL.find((x) => x.id === id);
  if (!l || !isOpen(l)) return;
  L = {
    l,
    steps: l.steps.map((s, i) => ({ ...s, _k: s._k || l.id + ':' + i })),
    i: 0,
    sel: null,
    phase: 'ans',
    firstWrong: new Set(),
    qs: l.steps.filter((s) => s.t === 'q').length,
  };
  lesson.style.setProperty('--c', TOPICS[l.topic].cat.c);
  $('lTitle').textContent = l.name;
  $('lSub').textContent =
    TOPICS[l.topic].name +
    (TOPICS[l.topic].lessons.length > 1
      ? ' · ' + (TOPICS[l.topic].lessons.indexOf(l) + 1) + '/' + TOPICS[l.topic].lessons.length
      : '');
  lesson.hidden = false;
  document.body.style.overflow = 'hidden';
  document.body.classList.add('notab');
  step();
  $('closeL').focus();
}
function closeLesson() {
  stopPlay();
  lesson.hidden = true;
  document.body.classList.remove('notab');
  lesson.classList.remove('noTap');
  document.body.style.overflow = '';
  L = null;
  route();
}

function step() {
  const s = L.steps[L.i];
  L.sel = null;
  L.phase = 'ans';
  segDraw(L.i / L.steps.length);
  lesson.classList.toggle('noTap', s.t === 'q');
  foot.className = 'lf';
  fb.innerHTML = '';
  if (s.t === 'tour') {
    L.k = 0;
    L.seen = new Set([0]);
    box.innerHTML = slipDoc(true);
    tourShow();
    return;
  }
  if (s.t === 'c') {
    box.innerHTML = `<div class="cardtop"><span class="tag">${s.tag || TOPICS[L.l.topic].name}</span></div><h2>${s.h}</h2><div class="body">${s.b}${s.x ? cmpHTML() : ''}</div>${s.ex ? `<details class="more"><summary>${exLabel(s.ex.h)}</summary><div class="body">${s.ex.b}</div></details>` : ''}`;
    act.textContent = 'הבנתי';
    act.disabled = false;
  } else {
    box.innerHTML = `<span class="tag">${s.retry ? 'עוד ניסיון' : 'שאלה'}</span><h2>${s.q}</h2><div class="opts" role="radiogroup" aria-label="תשובות">${s.o.map((o, i) => `<button class="opt" role="radio" aria-checked="false" data-o="${i}" data-n="${i + 1}">${o}</button>`).join('')}</div>${s.r ? `<details class="peek"><summary>הצצה בתלוש</summary>${slipDoc(false)}</details>` : ''}`;
    act.textContent = 'בדיקה';
    act.disabled = true;
  }
  box.parentElement.scrollTop = 0;
}

let playT = null;
function stopPlay() {
  if (playT) {
    clearInterval(playT);
    playT = null;
  }
  const b = $('playB');
  if (b) b.textContent = '▶ נגן';
}
function tourShow() {
  const st = STOPS[L.k],
    last = L.k === STOPS.length - 1;
  document.querySelectorAll('#tourDoc .sec').forEach((e) => e.classList.toggle('on', e.dataset.s === st[0]));
  const on = document.querySelector('#tourDoc .sec.on');
  if (on)
    on.scrollIntoView({
      block: 'center',
      behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
    });
  foot.className = 'lf';
  fb.innerHTML = `<div class="tp"><div class="cardtop"><span class="tag">${L.k + 1} מתוך ${STOPS.length}</span>${askBtn('tour')}</div><b>${st[1]}</b><p>${st[2]}</p></div>
  <div class="tctl"><button class="sbtn" id="prevB" ${L.k ? '' : 'disabled'}>→ הקודם</button><button class="sbtn" id="playB">${playT ? '❚❚ עצור' : '▶ נגן'}</button></div>`;
  $('prevB').onclick = () => {
    stopPlay();
    L.k--;
    tourShow();
  };
  $('playB').onclick = () => {
    if (playT) return stopPlay();
    playT = setInterval(() => {
      if (!L || L.steps[L.i].t !== 'tour' || L.k >= STOPS.length - 1) return stopPlay();
      L.k++;
      L.seen.add(L.k);
      tourShow();
    }, 7000);
    $('playB').textContent = '❚❚ עצור';
  };
  act.textContent = last ? 'לשאלות' : 'הבא';
  act.disabled = false;
  segDraw((L.i + L.k / STOPS.length) / L.steps.length);
}
function check() {
  const s = L.steps[L.i];
  if (s.t === 'tour') {
    stopPlay();
    if (L.k < STOPS.length - 1) {
      L.k++;
      L.seen.add(L.k);
      return tourShow();
    }
    L.i++;
    return step();
  }
  if (s.t === 'c') {
    L.i++;
    return L.i < L.steps.length ? step() : finish();
  }
  if (L.phase === 'fb') {
    L.i++;
    return L.i < L.steps.length ? step() : finish();
  }
  if (L.sel == null) return;
  const ok = L.sel === s.a;
  box.querySelectorAll('.opt').forEach((b, i) => {
    b.disabled = true;
    if (i === s.a) b.classList.add('ok');
    else if (i === L.sel) b.classList.add('no');
  });
  const rv = L.l.id === 'review-0';
  if (!ok) {
    if (!s.retry) {
      L.firstWrong.add(s.q);
      L.steps.push({ ...s, retry: true });
      if (!/^(mine|review)/.test(L.l.id) || rv) missAdd(s._k, rv);
    }
  } else if (rv) {
    if (!s.retry) missPass(s._k);
  } // review: a first-try correct answer moves the question one box on
  else if (!s.retry) missDrop(s._k);
  foot.className = 'lf ' + (ok ? 'ok' : 'no');
  buzz(ok ? 15 : [30, 60, 30]);
  fb.innerHTML = `<div class="cardtop"><b>${ok ? 'נכון!' : 'לא בדיוק'}</b></div>${s.e}`;
  act.textContent = 'המשך';
  L.phase = 'fb';
}

function finish() {
  const l = L.l,
    score = L.qs ? Math.round((100 * (L.qs - L.firstWrong.size)) / L.qs) : 100;
  const first = S.done[l.id] == null;
  const gain = first ? 10 + (score === 100 ? 5 : 0) : 3;
  const lv0 = level(),
    g0 = goalDone();
  S.done[l.id] = Math.max(score, S.done[l.id] || 0);
  S.xp += gain;
  const t = day();
  if (S.last !== t) {
    S.streak = S.last === yest() ? S.streak + 1 : 1;
    S.last = t;
  }
  trackDay();
  const lv1 = level(),
    fa = checkAch(l.id === 'review-0' ? 'review' : null);
  save(true);
  header();
  const wins = [
    lv1.n > lv0.n ? ['lv', 'עלית לרמה ' + lv1.n] : null,
    !g0 && goalDone() ? ['goal', 'היעד היומי הושלם'] : null,
    ...fa.map((a) => ['ach', 'הישג חדש: ' + a[1]]),
  ].filter(Boolean);
  const lvFrom = lv1.n > lv0.n ? 0 : lv0.pct / 100;
  segDraw(1);
  lesson.classList.add('noTap');
  foot.className = 'lf';
  fb.innerHTML = '';
  buzz([20, 40, 20, 40, 60]);
  const nx =
      TOPICS[l.topic].lessons[l.i + 1] ||
      (L.l.id.startsWith('review') || L.l.id.startsWith('mine') ? null : recNext()),
    tl = TOOLFOR[l.topic],
    tt =
      tl &&
      (TOOLS().find((x) => x[0] === tl) ||
        (tl === 'slip'
          ? ['slip', 'בדיקת התלוש שלי', 'מעלים או מקלידים, ועוברים ביחד']
          : tl === 'jobq'
            ? ['jobq', '10 שאלות לפני עבודה חדשה', 'מה לשאול לפני שחותמים']
            : null));
  box.innerHTML = `<div class="done2">${confetti()}<div class="badge2">${SV('M5 12l5 5 9-10', 3)}</div><small>השיעור הושלם</small><h2>${l.name}</h2>
  <div class="k3"><div><b style="color:var(--xp)" dir="ltr">+<span data-count="${gain}">0</span></b><span>נקודות</span></div><div><b style="color:var(--ok)"><span data-count="${score}" data-suf="%">0%</span></b><span>דיוק</span></div><div><b style="color:var(--home)">${S.streak}</b><span>ימי רצף</span></div></div>
  <div class="lvrow"><span>רמה ${lv1.n}</span><span class="lvbar" role="progressbar" aria-label="התקדמות לרמה הבאה" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${lv1.pct}" style="--from:${lvFrom};--to:${lv1.pct / 100}"><i></i></span></div>
  ${wins.length ? `<ul class="wins">${wins.map(([k, w], i) => `<li class="w-${k}" style="--i:${i}">${SV(k === 'lv' ? 'M12 19V5M5 12l7-7 7 7' : k === 'goal' ? 'M5 12l5 5 9-10' : 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z', 2.4)}${w}</li>`).join('')}</ul>` : ''}
  ${score < 60 && !/^(review|mine)/.test(l.id) ? `<p class="hint">השאלות שהיו קשות נשמרו לחזרה חכמה. אפשר לחזור עליהן כבר היום.</p>` : ''}
  ${tt ? `<a class="nextt" href="#tool-${tt[0]}" data-closeto="1"><span class="ic" style="color:var(--save)">${SV(TI[tt[0]])}</span><span style="flex:1"><small>נסו את זה על המספרים שלכם</small><b style="display:block">${tt[1]}</b></span>${CHEV}</a>` : ''}
  ${nx ? `<p class="hint" style="margin-top:14px">הבא בתור: <b>${nx.name}</b></p>` : ''}</div>`;
  countUp(box);
  act.textContent = nx ? 'לשיעור הבא' : 'סיום';
  act.disabled = false;
  L.phase = 'end';
  L.next = nx && nx.id;
}

act.addEventListener('click', () => {
  if (!L) return;
  if (L.phase === 'end') {
    const n = L.next;
    if (n) {
      openLesson(n);
    } else closeLesson();
    return;
  }
  check();
});
box.addEventListener('keydown', (e) => {
  const sc = e.target.closest('#tourDoc .sec');
  if (sc && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    sc.click();
  }
});
box.addEventListener('click', (e) => {
  const sc = e.target.closest('#tourDoc .sec');
  if (sc && L) {
    stopPlay();
    L.k = STOPS.findIndex((x) => x[0] === sc.dataset.s);
    L.seen.add(L.k);
    return tourShow();
  }
  const b = e.target.closest('.opt');
  if (!b || !L || L.phase !== 'ans') return;
  L.sel = +b.dataset.o;
  box.querySelectorAll('.opt').forEach((x) => x.setAttribute('aria-checked', x === b));
  act.disabled = false;
});
$('closeL').addEventListener('click', closeLesson);
box.addEventListener('click', (e) => {
  const a = e.target.closest('[data-closeto]');
  if (!a) return;
  e.preventDefault();
  const h = a.getAttribute('href').slice(1);
  stopPlay();
  lesson.hidden = true;
  document.body.classList.remove('notab');
  lesson.classList.remove('noTap');
  document.body.style.overflow = '';
  L = null;
  location.hash = h;
});
$('lesson').addEventListener('click', (e) => {
  const b = e.target.closest('[data-askctx]');
  if (!b || !L) return;
  e.stopPropagation();
  const s = L.steps[L.i];
  let title, text;
  if (b.dataset.askctx === 'tour') {
    const st = STOPS[L.k];
    title = st[1] + ' (בתלוש)';
    text = st[1] + ': ' + st[2];
  } else if (b.dataset.askctx === 'q') {
    title = plain(s.q);
    text = 'שאלה: ' + plain(s.q) + ' | התשובה הנכונה: ' + plain(s.o[s.a]) + ' | הסבר: ' + plain(s.e);
  } else {
    title = plain(s.h);
    text = plain(s.h) + ': ' + plain(s.b) + (s.ex ? ' | דוגמה: ' + plain(s.ex.b) : '');
  }
  openChat(null, { title, text });
});
document.addEventListener('keydown', (e) => {
  if (lesson.hidden) return;
  if (e.key === 'Escape') closeLesson();
  if (e.key === 'Enter' && !act.disabled && document.activeElement === document.body) act.click();
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('input,textarea')) {
    const rtl = document.documentElement.dir === 'rtl';
    lessonNav((e.key === 'ArrowLeft') === rtl ? 1 : -1);
  }
  if (/^[1-4]$/.test(e.key) && L && L.phase === 'ans') {
    const b = box.querySelectorAll('.opt')[+e.key - 1];
    if (b) b.click();
  }
});
