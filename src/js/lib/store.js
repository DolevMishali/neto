// State S and its persistence in localStorage.
/* ===== store: versioned, validated local persistence with debounced writes =====
   Everything lives in this browser only (localStorage, one key). Schema 2 adds v, ach (achievements)
   and mdue (review due dates); older data loads unchanged. If storage is blocked, progress stays in memory.
   The accounts build (ACC, see i18n/build.py) keeps one key per signed-in user, and account/sync.js sends it to
   the server. Which user it is, the language and the theme are in DEV_KEY, which the page reads before the app. */
const SCHEMA = 2;
const ACCT = typeof ACC === 'undefined' ? null : ACC;
const DEV_KEY = 'neto-dev';
function devRead() {
  try {
    return Object(JSON.parse(localStorage.getItem(DEV_KEY) || '{}'));
  } catch (e) {
    return {};
  }
}
const devUid = () => (/^[0-9a-f-]{36}$/.test(devRead().uid) ? devRead().uid : null);
const UID = ACCT ? devUid() : null;
const STORE_KEY = !ACCT ? 'shekel-v1' : UID ? 'neto-u-' + UID : 'neto-out';
// lang: the language the page opened in (LANG, injected by the build: the stored choice, or for a new
// visitor the phone's language when Neto has it)
/** @type {State} */
let S = {
  done: {},
  xp: 0,
  streak: 0,
  last: '',
  big: false,
  theme: 'auto',
  lang: typeof LANG === 'string' ? LANG : 'he',
};
// off: the user is leaving, nothing more is written; saved: called after each write (accounts)
const STORE = { mem: false, t: 0, raw: null, off: false, saved: () => {} };
/* Checks for stored data. What is stored can come from a backup file, so it is not trusted: values of S are
   written into HTML and used in calculations. A check returns the clean value, or undefined to drop it. */
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const ck = (ok) => (x) => (ok(x) ? x : undefined);
const ckNum = ck((x) => typeof x === 'number' && isFinite(x) && x >= 0),
  ckStr = ck((x) => typeof x === 'string'),
  ckBool = ck((x) => typeof x === 'boolean'),
  ckMark = ck((x) => typeof x === 'boolean' || (typeof x === 'number' && isFinite(x))),
  ckField = ck((x) => typeof x === 'string' || typeof x === 'number'), // a typed field; escaped where it is shown
  ckDate = ck((x) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x)),
  ckCode = ck((x) => typeof x === 'string' && /^[A-Z0-9]{8}$/.test(x)); // class code
const ckNull = (f) => (x) => (x === null ? null : f(x));
const ckList = (f) => (x) =>
  Array.isArray(x) ? x.map((y) => f(y)).filter((y) => y !== undefined) : undefined;
const ckMap = (f) => (x) =>
  isObj(x)
    ? Object.fromEntries(
        Object.entries(x)
          .map(([k, y]) => [k, f(y)])
          .filter(([, y]) => y !== undefined),
      )
    : undefined;
// an object with known fields: a bad field is dropped, a missing one is filled from def, and without the
// fields in need the whole object is dropped. Fields it does not know are kept (data of a newer version).
const ckRec =
  (shape, def = {}, need = []) =>
  (x) => {
    if (!isObj(x)) return undefined;
    const out = {};
    for (const k of Object.keys(x)) {
      const y = own(shape, k) ? shape[k](x[k]) : x[k];
      if (y !== undefined) out[k] = y;
    }
    if (need.some((k) => out[k] == null)) return undefined;
    for (const k in def) if (!(k in out)) out[k] = JSON.parse(JSON.stringify(def[k]));
    return out;
  };
// the record of a topic test or a class unit test (examRecord in lib/exam.js)
const ckTest = ckRec(
  {
    best: ckNum,
    last: ckNum,
    tries: ckNum,
    prev: ckList(ckStr),
    weak: ckList(ckStr),
    pass: ckNull(ckDate),
  },
  { best: 0, last: 0, tries: 0, prev: [], weak: [] },
);
// class mode (the fields are described in class/class.js)
const ckClass = ckRec(
  {
    name: ckStr,
    code: ckCode,
    id: ckNum,
    units: ckList(ckStr),
    at: ckStr,
    res: ckMap(ckMap(ckRec({ done: ckNum, score: ckNull(ckNum) }, { done: 0, score: null }))),
  },
  { res: {} },
  ['name', 'code', 'id', 'units'],
);
const ckStudent = ckRec(
  {
    code: ckCode,
    id: ckNum,
    units: ckList(ckStr),
    nick: ckStr,
    done: ckMap(ckNum),
    tests: ckMap(ckTest),
  },
  { done: {}, tests: {} },
  ['code', 'id', 'units', 'nick'],
);
/** @type {Record<Exclude<keyof State, 'v'>, (x: any) => any>} a key of State without a check is a type error */
const S_SHAPE = {
  done: ckMap(ckMark),
  miss: ckMap(ckMark),
  mdue: ckMap(ckStr),
  ach: ckMap(ckStr),
  rl: ckMap(ckMark),
  rs: ckMap(ckMark),
  rw: ckMap(ckMark),
  mt: ckMap(ckField), // the day it was marked
  bud: ckRec({ inc: ckField, v: ckMap(ckField) }, { inc: '', v: {} }),
  rg: ckMap(ck(isObj)), // each year is checked by rgYear() when it is read
  ut: ckMap(ckTest),
  gm: ckRec(
    {
      r: ckNum,
      v: ckNum,
      run: ckNum,
      w: ckNum,
      at: ckNum,
      k: ckMap(ckNum),
      kd: ckMap(ckDate),
      miss: ckMap(ckNum),
      pd: ckDate,
      pm: ckNum,
      best: ckNum,
      q: ckBool,
    },
    { r: 0, v: 0, run: 0, w: 0, at: 0, k: {}, kd: {}, miss: {} },
  ),
  xp: ckNum,
  streak: ckNum,
  opens: ckNum,
  rfHide: ckNum,
  hm: ckNull(ckNum),
  age: ck((x) => Number.isInteger(x) && x >= 0 && x <= 110),
  ageAt: ckDate,
  ageSet: ckMark,
  status: ckNull((x) => (typeof x === 'string' ? x : ckList(ckStr)(x))), // one string in old data
  ints: ckList(ckNum),
  days: ckList(ckStr),
  rf: ckList(ckMark),
  ev: ckList(ckStr),
  mq: ckList(ckStr),
  last: ckStr,
  lang: ck((x) => typeof x === 'string' && /^[a-z]{2}$/.test(x)),
  theme: ck((x) => ['auto', 'dark', 'light'].includes(x)),
  big: ckBool,
  rmute: ckBool,
  cls: ckRec({
    mode: ckNull(ck((x) => x === 'class')),
    role: ckNull(ck((x) => x === 'teacher' || x === 'student')),
    tu: ckNull(ckStr),
    demo: ckBool,
    tc: ckMap(ckList(ckClass)),
    st: ckNull(ckStudent),
    fails: ckNum,
    lock: ckNum,
  }),
};
// Clean a stored state. bad = the keys that were dropped or repaired (the caller then keeps the original);
// keys this version does not know are kept as written.
function sanitize(v) {
  const out = {},
    bad = [];
  for (const k of Object.keys(v)) {
    const y = own(S_SHAPE, k) ? S_SHAPE[k](v[k]) : v[k];
    if (y !== undefined) out[k] = y;
    if (y === undefined || JSON.stringify(y) !== JSON.stringify(v[k])) bad.push(k);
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
  if (ACCT) return; // the name of the window can be read by the next site opened in it
  try {
    if (raw) window.name = HANDOFF + raw;
    else if (String(window.name).startsWith(HANDOFF)) window.name = '';
  } catch (_) {}
}
(function load() {
  let raw = null;
  const kept = !ACCT && String(window.name).startsWith(HANDOFF) ? window.name.slice(HANDOFF.length) : null;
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
if (ACCT) {
  S.lang = typeof LANG === 'string' ? LANG : 'he';
  S.theme = S_SHAPE.theme(devRead().theme) || 'auto';
}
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
  // signed out, or another user signed in, in another tab: this page's state must not come back
  if (ACCT && !STORE.mem && (STORE.off || devUid() !== UID)) return;
  const ext = changedElsewhere();
  if (ext) {
    adopt(ext);
    return;
  }
  try {
    const raw = JSON.stringify(S);
    if (ACCT) localStorage.setItem(DEV_KEY, JSON.stringify({ uid: UID, lang: S.lang, theme: S.theme }));
    if (!ACCT || UID) {
      localStorage.setItem(STORE_KEY, raw);
      STORE.raw = raw;
    }
    STORE.mem = false;
    handoff(null);
    STORE.saved();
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
