// State S and its persistence in localStorage.
/* ===== store: versioned, validated local persistence with debounced writes =====
   Everything lives in this browser only (localStorage, one key). Schema 2 adds v, ach (achievements)
   and mdue (review due dates); older data loads unchanged. If storage is blocked, progress stays in memory. */
const STORE_KEY = 'shekel-v1',
  SCHEMA = 2;
// lang: the language the page opened in (LANG, injected by the build: the stored choice, or for a new
// visitor the phone's language when Neto has it)
let S = {
  done: {},
  xp: 0,
  streak: 0,
  last: '',
  big: false,
  theme: 'auto',
  lang: typeof LANG === 'string' ? LANG : 'he',
};
const STORE = { mem: false, t: 0, raw: null };
function sanitize(v) {
  // drop only keys whose type is wrong; everything else is kept as written
  const obj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x),
    num = (x) => typeof x === 'number' && isFinite(x) && x >= 0;
  const shape = {
    done: obj,
    miss: obj,
    mdue: obj,
    ach: obj,
    rl: obj,
    rs: obj,
    rw: obj,
    bud: obj,
    xp: num,
    streak: num,
    opens: num,
    rfHide: num,
    rf: Array.isArray,
    ev: Array.isArray,
    mq: Array.isArray,
    mt: obj,
    rg: obj,
    days: Array.isArray,
    last: (x) => typeof x === 'string',
    ageAt: (x) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x),
    cls: obj,
    ut: obj,
  };
  const out = {},
    bad = [];
  for (const k in v) {
    if (shape[k] && !shape[k](v[k])) bad.push(k);
    else out[k] = v[k];
  }
  out.v = SCHEMA;
  return { out, bad };
}
const DEFAULTS = JSON.stringify(S);
// Parse a stored value into S. Unreadable data is kept aside under STORE_KEY-bad, never thrown away.
function adopt(raw) {
  STORE.raw = raw;
  if (!raw) return;
  let v = null;
  try {
    v = JSON.parse(raw);
  } catch (e) {}
  const keep = () => {
    try {
      localStorage.setItem(STORE_KEY + '-bad', raw);
    } catch (_) {}
  };
  if (!v || typeof v !== 'object' || Array.isArray(v)) return keep();
  const { out, bad } = sanitize(v);
  if (bad.length) keep();
  S = Object.assign(JSON.parse(DEFAULTS), out);
}
// When storage is blocked (some embedding frames), S is also kept in window.name, which survives a reload in
// the same tab: switching language or class mode reloads the page, and the choice must not be lost.
const HANDOFF = 'neto-s:';
function handoff(raw) {
  try {
    if (raw) window.name = HANDOFF + raw;
    else if (String(window.name).startsWith(HANDOFF)) window.name = '';
  } catch (_) {}
}
(function load() {
  let raw = null;
  const kept = String(window.name).startsWith(HANDOFF) ? window.name.slice(HANDOFF.length) : null;
  try {
    raw = localStorage.getItem(STORE_KEY);
  } catch (e) {
    STORE.mem = true;
    adopt(kept);
    return;
  }
  try {
    localStorage.setItem(STORE_KEY + '-probe', '1');
    localStorage.removeItem(STORE_KEY + '-probe');
  } catch (e) {
    STORE.mem = true;
  } // reading may work while writing is refused
  adopt(STORE.mem && kept ? kept : raw);
  STORE.raw = raw; // what storage holds, so changedElsewhere() does not take it for a newer copy
})();
// If the stored value changed behind our back (another tab, an import, a test), that newer data wins:
// adopt it instead of overwriting it with this page's older copy. Our own unsaved debounced change is
// small by design (lesson results are saved immediately), so dropping it is the safe side.
function changedElsewhere() {
  try {
    const cur = localStorage.getItem(STORE_KEY);
    return cur !== STORE.raw && cur !== null ? cur : null;
  } catch (e) {
    return null;
  }
}
function flush() {
  clearTimeout(STORE.t);
  STORE.t = 0;
  const ext = changedElsewhere();
  if (ext) {
    adopt(ext);
    return;
  }
  try {
    const raw = JSON.stringify(S);
    localStorage.setItem(STORE_KEY, raw);
    STORE.raw = raw;
    STORE.mem = false;
    handoff(null);
  } catch (e) {
    STORE.mem = true;
    handoff(JSON.stringify(S));
  }
}
const save = (now) => {
  clearTimeout(STORE.t);
  if (now === true) return flush();
  STORE.t = setTimeout(flush, 300);
};
// write a pending change before the page goes away (only if one is pending, so other tabs are not overwritten)
addEventListener('pagehide', () => {
  if (STORE.t) flush();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && STORE.t) flush();
});
// another tab saved: take its data and redraw, so the two tabs never fight over progress
addEventListener('storage', (e) => {
  if (e.key !== STORE_KEY || e.newValue === null) return;
  clearTimeout(STORE.t);
  STORE.t = 0;
  adopt(e.newValue);
  if (typeof route === 'function') route();
});
