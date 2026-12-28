// Lesson player: open/close, steps, answers, tour, keyboard and swipe.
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
      const d = swipeDir(dx, dy, document.documentElement.dir === 'rtl');
      if (d) lessonNav(d);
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
// preview: opened from a tool's "why does this happen?"; a lesson that is still locked in the
// learning path plays, but finishing it records no progress and no points
function openLesson(id, obj, preview) {
  const l = obj || ALL.find((x) => x.id === id),
    open = l && (isOpen(l) || clsOpen(l) || !!l.exam);
  if (!l || (!open && !preview)) return;
  L = {
    l,
    preview: !open,
    steps: loopSteps(l, obj ? null : LOOP[l.id]).map((s) => mixOpts(s)), // a review or a test (obj) keeps its own order
    i: 0,
    sel: null,
    phase: 'ans',
    firstWrong: new Set(),
    qs: l.steps.filter((s) => s.t === 'q').length,
    guess: null, // the answer picked for the opening guess: {o: its text (none for true/false), ok}
  };
  $('lbody').removeAttribute('tabindex'); // set only on a test's result screen
  lesson.style.setProperty('--c', TOPICS[l.topic].cat.c);
  $('lTitle').textContent = l.name;
  const pos = lessonPos(l);
  $('lSub').textContent =
    TOPICS[l.topic].name +
    (l.utest ? ' · מבחן סוף נושא' : '') +
    (!l.exam && pos.n > 1 ? ' · ' + pos.i + '/' + pos.n : '');
  // modal: what is behind the lesson cannot be reached by Tab or a screen reader
  lessonOpener = document.activeElement;
  [app, $('tabbar')].forEach((e) => e && (e.inert = true));
  lesson.hidden = false;
  document.body.style.overflow = 'hidden';
  document.body.classList.add('notab');
  $('closeL').focus(); // for a step with no heading of its own (the payslip tour)
  step();
}
// hide the lesson and give the page behind it back (scroll, tab bar, and no longer inert)
function hideLesson() {
  stopPlay();
  lesson.hidden = true;
  document.body.classList.remove('notab');
  lesson.classList.remove('noTap');
  document.body.style.overflow = '';
  [app, $('tabbar')].forEach((e) => e && (e.inert = false));
  L = null;
}
function closeLesson() {
  hideLesson();
  route();
  focusBack(lessonOpener);
}
// the element that opened the lesson, to return focus to on close
let lessonOpener = null;
// Move focus to the heading of the card, question or result just drawn, so a screen reader reads it.
// Enter still goes on from there (see keydown below).
function focusCard() {
  const h = box.querySelector('h2');
  if (!h) return;
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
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
    box.innerHTML = `<div class="cardtop"><span class="tag" id="stTag">${s.tag || TOPICS[L.l.topic].name}</span></div>${L.guess && L.i === 1 ? `<p class="hint">${L.guess.o ? `הניחוש שלכם: <b>${L.guess.o}</b>.` : 'הניחוש נשמר.'} נחזור לשאלה הזאת בסוף.</p>` : ''}<h2 aria-describedby="stTag">${s.h}</h2><div class="body">${s.b}${s.x ? cmpHTML() : ''}</div>${s.ex ? `<details class="more"><summary>${exLabel(s.ex.h)}</summary><div class="body">${s.ex.b}</div></details>` : ''}`;
    act.textContent = 'הבנתי';
    act.disabled = false;
  } else {
    const tag = s.guess ? 'קודם מנחשים' : s.retry ? 'עוד ניסיון' : s.last ? 'השאלה מהפתיחה' : 'שאלה';
    box.innerHTML = `<span class="tag" id="stTag">${tag}</span><h2 aria-describedby="stTag">${s.q}</h2><div class="opts" role="radiogroup" aria-label="תשובות">${s.o.map((o, i) => `<button class="opt" role="radio" aria-checked="false" data-o="${i}" data-n="${i + 1}">${o}</button>`).join('')}</div>${s.guess ? `<p class="hint">ניחוש לא נספר כטעות. התשובה מחכה בשיעור.</p>` : ''}${s.r && !s.guess ? `<details class="peek"><summary>הצצה בתלוש</summary>${slipDoc(false)}</details>` : ''}`;
    act.textContent = s.guess ? 'זה הניחוש שלי' : 'בדיקה';
    act.disabled = true;
  }
  box.parentElement.scrollTop = 0;
  focusCard();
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
  // what had focus was just redrawn (the card before the tour, or the "back" button): the text is read out
  // as a live region, and the next button takes focus
  if (document.activeElement === document.body) act.focus({ preventScroll: true });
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
  if (s.guess) {
    L.guess = { o: isTF(s) ? '' : s.o[L.sel], ok }; // "your guess: true" would read as "you were right"
    L.i++;
    return step();
  }
  box.querySelectorAll('.opt').forEach((b, i) => {
    b.disabled = true;
    if (i === s.a) b.classList.add('ok');
    else if (i === L.sel) b.classList.add('no');
  });
  const rv = L.l.id === 'review-0';
  if (!ok) {
    if (!s.retry) {
      L.firstWrong.add(s.q);
      if (!L.l.exam) L.steps.push(mixOpts({ ...s, retry: true })); // a unit test counts the first answer only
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

act.addEventListener('click', () => {
  if (!L) return;
  if (L.phase === 'end') {
    const n = L.next;
    const after = L.after;
    if (n && n.startsWith('exam:')) examStart(n.slice(5));
    else if (n) openLesson(n);
    else {
      closeLesson();
      if (after && location.hash.slice(1) !== after) location.hash = after;
    }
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
  hideLesson();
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
  const at = document.activeElement;
  if (e.key === 'Enter' && !e.repeat && !act.disabled && (at === document.body || at.matches('#stepBox h2')))
    act.click();
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('input,textarea')) {
    const rtl = document.documentElement.dir === 'rtl';
    lessonNav((e.key === 'ArrowLeft') === rtl ? 1 : -1);
  }
  if (/^[1-4]$/.test(e.key) && L && L.phase === 'ans') {
    const b = box.querySelectorAll('.opt')[+e.key - 1];
    if (b) b.click();
  }
});
