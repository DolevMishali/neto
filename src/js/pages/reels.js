// Page: reels feed.
/* ===== reels ===== */
const REELS = [
  {
    id: 'r3',
    src: 'reels/r3.mp4',
    poster: 'reels/r3.jpg',
    title: 'עשר שנים ששוות 370 אלף ₪',
    sub: 'ריבית דריבית, ב-45 שניות',
    topic: 'compound',
    tool: 'invest',
    toolName: 'במה לחסוך?',
    date: '12.12.2026',
    q: {
      q: 'מה זה ריבית דריבית?',
      o: ['ריבית שמשלמים לבנק פעמיים', 'גם הרווחים מתחילים להרוויח', 'ריבית שמשתנה כל שנה'],
      a: 1,
      e: 'הרווחים מצטרפים לסכום ומרוויחים בעצמם. לכן הזמן הוא הגורם החזק ביותר, וכדאי להתחיל מוקדם.',
    },
  },
  {
    id: 'r2',
    src: 'reels/r2.mp4',
    poster: 'reels/r2.jpg',
    title: 'מי אכל לי את המשכורת?',
    sub: 'תלוש שכר, ב-40 שניות',
    topic: 'payslip',
    tool: 'slip',
    toolName: 'בדיקת התלוש שלי',
    date: '12.12.2026',
    q: {
      q: 'ההפרשה לפנסיה שיורדת מהתלוש היא…',
      o: ['כסף שהולך לאיבוד', 'חיסכון שלכם לפרישה', 'עוד מס'],
      a: 1,
      e: '6% מהשכר הולכים לחיסכון הפנסיוני שלכם, והמעסיק מפריש עוד משלו.',
    },
  },
  {
    id: 'r1',
    src: 'reels/r1.mp4',
    poster: 'reels/r1.jpg',
    title: 'המדינה אולי חייבת לך כסף',
    sub: 'החזר מס, ב-44 שניות',
    topic: 'tax',
    tool: 'refund',
    toolName: 'בדיקת החזר מס',
    date: '11.12.2026',
    q: {
      q: 'כמה שנים אחורה אפשר לבקש החזר מס?',
      o: ['שנה אחת', '3 שנים', '6 שנים'],
      a: 2,
      e: 'אפשר להגיש בקשה עד 6 שנים אחורה, בחינם, באתר רשות המסים.',
    },
  },
];
const RI = {
  heart:
    'M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 5.3 3.1 1.7-1.9 3.2-3.1 5.3-3.1 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z',
  save: 'M6 3h12v18l-6-4.5L6 21z',
  share: 'M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13',
  vol: 'M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
  mute: 'M11 5 6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6',
  play: 'M7 4v16l13-8z',
};
const RSV = (d, f) =>
  `<svg viewBox="0 0 24 24" fill="${f ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
let RIO = null,
  RBAR = 0,
  REELGO = null,
  RTAP = { t: 0, el: null },
  RHID = null;
// progress bar: one rAF loop for the playing reel only, drawn with transform (no layout work)
function reelBar(v) {
  cancelAnimationFrame(RBAR);
  const i = v.closest('.reel').querySelector('.rprog i');
  const f = () => {
    if (v.paused || !v.isConnected) return;
    if (v.duration) i.style.transform = `scaleX(${(v.currentTime / v.duration).toFixed(4)})`;
    RBAR = requestAnimationFrame(f);
  };
  f();
}
function reelLike(el, on, e) {
  const id = el.dataset.r,
    b = el.querySelector('[data-rlike]');
  S.rl[id] = on == null ? !S.rl[id] : on;
  save();
  b.setAttribute('aria-pressed', !!S.rl[id]);
  b.innerHTML = RSV(RI.heart, S.rl[id]) + '<span>אהבתי</span>';
  buzz(12);
  if (!S.rl[id]) return;
  b.classList.remove('pop');
  void b.offsetWidth;
  b.classList.add('pop');
  if (e && !REDUCE()) {
    const r = el.getBoundingClientRect(),
      h = document.createElement('span');
    h.className = 'hburst';
    h.setAttribute('aria-hidden', 'true');
    h.innerHTML = RSV(RI.heart, 1);
    h.style.left = e.clientX - r.left + 'px';
    h.style.top = e.clientY - r.top + 'px';
    el.appendChild(h);
    setTimeout(() => h.remove(), 900);
  }
}
// leaving the app pauses the reel; coming back resumes the same one
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    RHID = [...app.querySelectorAll('.reel video')].find((v) => !v.paused) || null;
    if (RHID) RHID.pause();
  } else if (RHID) {
    if (RHID.isConnected) reelPlay(RHID);
    RHID = null;
  }
});
function reelsPage() {
  S.rl = S.rl || {};
  S.rs = S.rs || {};
  S.rw = S.rw || {};
  document.body.classList.add('reelm');
  app.innerHTML = `<div class="reels" id="reels" role="feed" aria-label="רילס">
 ${REELS.map(
   (r, i) => `<article class="reel" data-r="${r.id}" aria-label="${r.title}">
  <video playsinline preload="${i ? 'metadata' : 'auto'}" poster="${r.poster}" src="${r.src}"></video>
  <button class="rtap" data-rtap="1" aria-label="הפעלה או עצירה"><span class="rpl">${RSV(RI.play, 1)}</span></button>
  <div class="rtop"><span></span><button class="rbtn rmute" data-rmute="1" aria-label="השתקה">${RSV(S.rmute ? RI.mute : RI.vol)}</button></div>
  <div class="ract">
   <button class="rbtn" data-rlike="${r.id}" aria-pressed="${!!S.rl[r.id]}" aria-label="אהבתי">${RSV(RI.heart, S.rl[r.id])}<span>אהבתי</span></button>
   <button class="rbtn" data-rsave="${r.id}" aria-pressed="${!!S.rs[r.id]}" aria-label="שמירה">${RSV(RI.save, S.rs[r.id])}<span>שמירה</span></button>
   <button class="rbtn" data-rshare="${r.id}" aria-label="שיתוף">${RSV(RI.share)}<span>שיתוף</span></button>
  </div>
  <div class="rbot"><span class="rchip">${TOPICS[r.topic] ? TOPICS[r.topic].name : ''}</span><h2>${r.title}</h2><p>${r.sub}</p>
   <div class="rcta"><a class="rgo" href="#tool-${r.tool}">${r.toolName}</a><a class="rgo2" href="#topic-${r.topic}">לשיעור המלא</a></div></div>
  <button class="rsnd" aria-label="הפעלת קול">${RSV(RI.mute)}הקישו להפעלת קול</button>
  <div class="rprog" aria-hidden="true"><i></i></div>
  <div class="rquiz" hidden></div>
 </article>`,
 ).join('')}
 <article class="reel rnext"><div class="rnx"><div class="rnxi">${RSV('M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z')}</div><h2>רילס חדש כל יום</h2><p>הרילס הבא יעלה מחר. בינתיים, אפשר להמשיך ללמוד.</p><a class="rgo" href="#">לשיעור הבא שלי</a></div></article>
 </div>`;
  const fit = () => {
    const tb = $('tabbar');
    document.documentElement.style.setProperty('--tbh', (tb ? tb.offsetHeight : 0) + 'px');
  };
  fit();
  setTimeout(fit, 50);
  const feed = $('reels');
  feed.querySelectorAll('video').forEach((v) => {
    const el = v.closest('.reel');
    v.addEventListener('ended', () => {
      el.querySelector('.rprog i').style.transform = 'scaleX(1)';
      reelEnd(el);
    });
    v.addEventListener('play', () => {
      el.classList.remove('paused');
      reelBar(v);
    });
    v.addEventListener('pause', () => el.classList.add('paused'));
  });
  if (RIO) RIO.disconnect();
  // only the reel that fills the screen plays; the one after it starts loading so the next swipe is instant
  RIO = new IntersectionObserver(
    (es) =>
      es.forEach((en) => {
        const v = en.target.querySelector('video');
        if (!v) return;
        if (en.isIntersecting && en.intersectionRatio > 0.6) {
          reelPlay(v);
          const nx = en.target.nextElementSibling && en.target.nextElementSibling.querySelector('video');
          if (nx && nx.preload !== 'auto') nx.preload = 'auto';
        } else v.pause();
      }),
    { threshold: [0, 0.6, 1] },
  );
  feed.querySelectorAll('.reel').forEach((r) => RIO.observe(r));
  if (REELGO) {
    const r = feed.querySelector(`[data-r="${REELGO}"]`);
    REELGO = null;
    if (r) feed.scrollTop = r.offsetTop;
  }
  ['pointerup', 'touchend', 'keydown'].forEach((ev) =>
    feed.addEventListener(ev, reelPrime, { passive: true }),
  );
}
function reelPlay(v) {
  v.muted = !!S.rmute;
  const el = v.closest('.reel');
  const p = v.play();
  if (p && p.catch)
    p.then(() => el.classList.remove('needsnd')).catch(() => {
      // the browser blocked sound without a fresh tap: play silently for now and ask for one tap, without changing the user's setting
      v.muted = true;
      v.play().catch(() => {});
      el.classList.add('needsnd');
    });
}
// prime every reel video inside a real user gesture, so the browser lets the next ones play with sound
let RPRIMED = false;
function reelPrime() {
  if (RPRIMED || S.rmute) return;
  RPRIMED = true;
  app.querySelectorAll('.reel video').forEach((v) => {
    if (!v.paused) return;
    v.muted = false;
    const q = v.play();
    if (q && q.then)
      q.then(() => {
        const r = v.closest('.reel').getBoundingClientRect();
        if (Math.abs(r.top) > 40) {
          v.pause();
          v.currentTime = 0;
        }
      }).catch(() => {});
  });
}
function reelSound(el) {
  const v = el.querySelector('video');
  S.rmute = false;
  save();
  el.classList.remove('needsnd');
  v.muted = false;
  v.play().catch(() => {});
  app.querySelectorAll('[data-rmute]').forEach((b) => (b.innerHTML = RSV(RI.vol)));
  reelPrime();
}
function reelEnd(el) {
  const r = REELS.find((x) => x.id === el.dataset.r);
  if (!r) return;
  S.rw[r.id] = 1;
  const fa = checkAch();
  save();
  if (fa.length) toast('הישג חדש: ' + fa[0][1]);
  const qz = el.querySelector('.rquiz');
  qz.innerHTML = `<div class="rqc"><small>שאלה אחת לפני שממשיכים</small><h3>${r.q.q}</h3>${r.q.o.map((o, i) => `<button class="opt" data-rq="${i}" data-n="${i + 1}">${o}</button>`).join('')}<div class="rqf" aria-live="polite"></div>
 <div class="rqa"><button class="rgo2" data-rreplay="1">לצפות שוב</button><button class="rgo" data-rnext="1">לרילס הבא</button></div></div>`;
  qz.hidden = false;
}
app.addEventListener('click', (e) => {
  const t = e.target;
  const el = t.closest('.reel');
  if (!el) return;
  if (el.classList.contains('needsnd') && (t.closest('[data-rtap]') || t.closest('.rsnd'))) {
    reelSound(el);
    return;
  }
  if (t.closest('[data-rtap]')) {
    const v = el.querySelector('video'),
      tog = () => {
        if (v.paused) reelPlay(v);
        else v.pause();
      };
    // a second tap within 300 ms is a double tap: undo the first tap's play/pause and like the reel
    if (RTAP.el === el && e.timeStamp - RTAP.t < 300) {
      RTAP = { t: 0, el: null };
      tog();
      reelLike(el, true, e);
      return;
    }
    RTAP = { t: e.timeStamp, el };
    tog();
    return;
  }
  if (t.closest('[data-rmute]')) {
    S.rmute = !S.rmute;
    save();
    app.querySelectorAll('.reel video').forEach((v) => (v.muted = S.rmute));
    if (!S.rmute) {
      el.classList.remove('needsnd');
      RPRIMED = false;
      reelPrime();
    }
    app.querySelectorAll('[data-rmute]').forEach((b) => (b.innerHTML = RSV(S.rmute ? RI.mute : RI.vol)));
    return;
  }
  if (t.closest('[data-rlike]')) {
    reelLike(el, null);
    return;
  }
  const sv = t.closest('[data-rsave]');
  if (sv) {
    const id = sv.dataset.rsave;
    S.rs[id] = !S.rs[id];
    save();
    sv.setAttribute('aria-pressed', !!S.rs[id]);
    sv.innerHTML = RSV(RI.save, S.rs[id]) + '<span>שמירה</span>';
    buzz(12);
    if (S.rs[id]) {
      sv.classList.remove('pop');
      void sv.offsetWidth;
      sv.classList.add('pop');
    }
    toast(S.rs[id] ? 'נשמר. אפשר למצוא אותו בפרופיל' : 'הוסר מהשמורים');
    return;
  }
  const sh = t.closest('[data-rshare]');
  if (sh) {
    const r = REELS.find((x) => x.id === sh.dataset.rshare);
    const txt = r.title + ' · ' + r.sub + ' · נטו';
    // inside an embedded page Web Share is refused: fall back to copying the text, and say so only if it worked
    const copy = () => {
      try {
        navigator.clipboard.writeText(txt).then(
          () => {
            sh.querySelector('span').textContent = 'הועתק';
            toast('הטקסט הועתק. אפשר להדביק ולשתף');
          },
          () => {},
        );
      } catch (_) {}
    };
    if (navigator.share)
      navigator.share({ title: 'נטו', text: txt }).catch((e) => {
        if (!e || e.name !== 'AbortError') copy();
      });
    else copy();
    return;
  }
  const q = t.closest('[data-rq]');
  if (q) {
    const r = REELS.find((x) => x.id === el.dataset.r);
    const i = +q.dataset.rq,
      ok = i === r.q.a;
    el.querySelectorAll('[data-rq]').forEach((b, j) => {
      b.disabled = true;
      if (j === r.q.a) b.classList.add('ok');
      else if (j === i) b.classList.add('no');
    });
    if (ok && !S.rw[r.id + 'q']) {
      S.rw[r.id + 'q'] = 1;
      S.xp += 3;
      save();
      header();
    }
    el.querySelector('.rqf').innerHTML = `<b>${ok ? 'נכון! +3 נקודות' : 'לא בדיוק'}</b> ${r.q.e}`;
    buzz(ok ? 15 : [30, 60, 30]);
    return;
  }
  if (t.closest('[data-rreplay]')) {
    el.querySelector('.rquiz').hidden = true;
    const v = el.querySelector('video');
    v.currentTime = 0;
    reelPlay(v);
    return;
  }
  if (t.closest('[data-rnext]')) {
    const n = el.nextElementSibling;
    if (n) n.scrollIntoView({ behavior: 'smooth' });
    return;
  }
});
