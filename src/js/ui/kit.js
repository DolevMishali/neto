// UI kit: spring animation, bottom sheet, toast.
/* ===== ui kit: spring, bottom sheet, toast ===== */
const REDUCE = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// damped spring on one number, driven by requestAnimationFrame; returns a cancel function
function spring(from, to, onStep, done, o = {}) {
  const k = o.k || 320,
    c = o.c || 30;
  let x = from,
    v = o.v || 0,
    last = performance.now(),
    id = 0;
  if (REDUCE()) {
    onStep(to);
    if (done) done();
    return () => {};
  }
  const f = (now) => {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    v += (-k * (x - to) - c * v) * dt;
    x += v * dt;
    if (Math.abs(x - to) < 0.5 && Math.abs(v) < 8) {
      onStep(to);
      if (done) done();
      return;
    }
    onStep(x);
    id = requestAnimationFrame(f);
  };
  id = requestAnimationFrame(f);
  return () => cancelAnimationFrame(id);
}
// SMIL ignores prefers-reduced-motion, so the logo is paused by hand; t = seconds into the loop to start from
function logoMotion(root, t) {
  const s = root && root.querySelector('svg.nlogo');
  if (!s || !s.pauseAnimations) return;
  try {
    if (REDUCE()) {
      s.pauseAnimations();
      s.setCurrentTime(0);
    } else if (t) s.setCurrentTime(t);
  } catch (e) {}
}
let SHEETS = 0; // sheets sliding out now
// modal bottom sheet (without o.ok it only offers a way out; its body holds the choices): focus trap, Escape, tap outside, drag or flick down to dismiss
function sheet(o) {
  const opener = document.activeElement,
    bg = document.createElement('div');
  bg.className = 'sheetbg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="shT"><div class="grab" aria-hidden="true"></div><h2 id="shT">${o.title}</h2><div class="shb">${o.body}</div><div class="sha">${o.ok ? `<button class="big-btn${o.danger ? ' danger' : ''}" data-shok="1">${o.ok}</button>` : ''}<button class="big-btn ghost" data-shno="1">ביטול</button></div></div>`;
  document.body.appendChild(bg);
  const sh = bg.firstElementChild,
    bgs = [app, $('tabbar')];
  bgs.forEach((e) => e && (e.inert = true));
  let y = 0,
    stop = () => {},
    closing = false;
  const H = () => sh.offsetHeight || 400;
  const set = (v) => {
    y = v;
    sh.style.transform = `translateY(${Math.max(0, v)}px)`;
    bg.style.setProperty('--o', Math.max(0, 1 - Math.max(0, v) / H()).toFixed(3));
  };
  set(H());
  stop = spring(H(), 0, set);
  const key = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
    if (e.key === 'Tab') {
      /** @type {Element[]} */
      const f = [...sh.querySelectorAll('button')],
        i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && i === f.length - 1) {
        e.preventDefault();
        f[0].focus();
      }
    }
  };
  function close(then) {
    if (closing) return;
    closing = true;
    SHEETS++;
    stop();
    document.removeEventListener('keydown', key, true);
    bgs.forEach((e) => e && (e.inert = false));
    stop = spring(
      y,
      H() + 24,
      set,
      () => {
        SHEETS--;
        bg.remove();
        if (then) then();
        else if (opener && opener.isConnected) opener.focus();
      },
      { k: 420, c: 34 },
    );
  }
  document.addEventListener('keydown', key, true);
  bg.addEventListener('click', (e) => {
    if (e.target === bg || e.target.closest('[data-shno]')) close();
    else if (e.target.closest('[data-shok]')) close(o.onOk);
  });
  let y0 = null,
    ly = 0,
    lt = 0,
    vel = 0;
  sh.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    stop();
    y0 = e.clientY - y;
    ly = e.clientY;
    lt = e.timeStamp;
    vel = 0;
    try {
      sh.setPointerCapture(e.pointerId);
    } catch (_) {}
  });
  sh.addEventListener('pointermove', (e) => {
    if (y0 == null) return;
    const dt = e.timeStamp - lt;
    if (dt > 0) vel = ((e.clientY - ly) / dt) * 1000;
    ly = e.clientY;
    lt = e.timeStamp;
    set(Math.max(0, e.clientY - y0));
  });
  const up = () => {
    if (y0 == null) return;
    y0 = null;
    if (y > H() * 0.35 || vel > 800) close();
    else stop = spring(y, 0, set, null, { v: vel });
  };
  sh.addEventListener('pointerup', up);
  sh.addEventListener('pointercancel', up);
  setTimeout(() => {
    const b = sh.querySelector(o.danger || !o.ok ? '[data-shno]' : '[data-shok]');
    if (b) b.focus();
  }, 40);
}
function toast(msg) {
  /** @type {any} */
  const t = $('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('on');
  void t.offsetWidth;
  t.classList.add('on');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('on'), 2600);
}
// save text as a file (calendar reminder, backup). Returns false where downloads are not possible
// (the Android app's WebView has no download handler), so the caller can offer another way.
// Inside the Claude artifact frame the page cannot download by itself: files go through the
// platform's "downloads" capability (declared on the artifact). dlCap: its namespace, or null.
const inArtifact = () => !!(window.claude && typeof window.claude.use === 'function');
let dlCap = null;
if (inArtifact())
  window.claude.use('downloads').then(
    (d) => (dlCap = d),
    () => (dlCap = null),
  );
// Offer a file. Returns false when this view cannot save files (the caller shows another way);
// done() runs once the file was saved, fail() when the save failed for a reason other than "no".
function download(name, text, type, done, fail) {
  if (document.documentElement.classList.contains('app-native')) return false;
  if (inArtifact()) {
    if (!dlCap) return false;
    dlCap.save({ filename: name, data: text }).then(
      () => done && done(),
      (e) => e && e.code !== 'declined' && fail && fail(),
    );
    return true;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  if (done) done();
  return true;
}
// after a re-render, put focus back on the element that opened something (or its re-rendered twin)
function focusBack(el) {
  let t = el && el !== document.body && el.isConnected ? el : null;
  if (!t && el && el !== document.body) {
    const attr = [...el.attributes].find((a) => a.name.startsWith('data-'));
    if (attr) t = app.querySelector(`[${attr.name}="${CSS.escape(attr.value)}"]`);
  }
  if (!t) {
    t = app.querySelector('h1');
    if (t) t.tabIndex = -1;
  }
  t?.focus({ preventScroll: true });
}
