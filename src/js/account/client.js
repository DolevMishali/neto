// Accounts (only in the accounts build, ACCT): signing in and out, and keeping S equal to the copy on the server.
/* S is always saved on the device first (lib/store.js) and sent a moment later, so learning goes on without a
   connection. Next to it is a small record of the last sync, META_KEY: {rev, base (the state sent then), me, dev (a random name of this device, for sv in lib/sync.js), sent (on its way)}.
   Signing in and out reload the page, so nothing of one user stays in memory for the next. */
const ACC_DOMAIN = '@neto.invalid', // same as in supabase/functions/admin/handler.js
  ACC_PASS = 'neto:';
const ACC_TERMS = '2027-01-01'; // the version of the terms a user accepts; a new one asks everybody again
/* The number of this version for the server, sent with each save. Raise it together with private.client.min_v (a new file in
   supabase/migrations) when older pages that are still open must stop saving: they keep what they hold, and reload. */
const CLIENT_V = 1;
const metaKey = (uid) => 'neto-m-' + uid;
const sb =
  ACCT && window.supabase
    ? window.supabase.createClient(ACCT.url, ACCT.key, {
        auth: { storageKey: 'neto-auth', detectSessionInUrl: false },
        // a request made while the page is closing is let finish (browsers allow this up to 64 KB)
        global: {
          fetch: (url, o = {}) =>
            fetch(url, { ...o, keepalive: document.hidden && String(o.body || '').length < 60000 }),
        },
      })
    : null;
const readKey = (k) => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || 'null');
    return isObj(v) ? v : null;
  } catch (e) {
    return null;
  }
};
const syncMeta = () => readKey(metaKey(UID)) || { rev: 0, base: {}, me: null };
const accMe = () => (UID ? syncMeta().me : null);
const newDev = () => Math.random().toString(36).slice(2, 10) || 'd';
const setMeta = (m) => localStorage.setItem(metaKey(UID), JSON.stringify({ ...m, dev: m.dev || newDev() }));
// a record without dev is of the version of 27.12.2026: what it holds can't be joined rightly, so the account's copy is taken
const isCut = (m) => !!m && !m.dev;
const syncDirty = (m = syncMeta()) => !same(syncPart(S, m.me && m.me.minor), noStamp(m.base));

/* ---------- sync ---------- */
const SYNC = { st: 'ok', t: 0, wait: 0, run: null, at: 0 }; // st: ok | wait | off (no connection) | err | old (a newer version is needed)
function syncState(st) {
  SYNC.st = st;
  const e = $('accSt');
  if (e) e.textContent = syncText();
}
const syncText = () =>
  ({
    ok: 'הכול שמור בחשבון',
    wait: 'שומר…',
    off: 'אין חיבור. נשמר במכשיר ויישלח כשיחזור.',
    err: 'השמירה בחשבון לא הצליחה. ההתקדמות שמורה במכשיר.',
    old: 'יש גרסה חדשה של נטו. ההתקדמות שמורה במכשיר הזה ותישלח אחרי רענון הדף.',
  })[SYNC.st];
function syncSoon(ms = 2000) {
  clearTimeout(SYNC.t);
  SYNC.t = setTimeout(syncNow, ms);
}
// one sync at a time in this browser, also between tabs; a call during a run waits for that run
function syncNow() {
  clearTimeout(SYNC.t);
  SYNC.t = 0;
  if (SYNC.run) {
    syncSoon();
    return SYNC.run;
  }
  const job = () => syncRun().catch(() => syncState('err'));
  SYNC.run = (navigator.locks ? navigator.locks.request('neto-sync', job) : job()).finally(() => {
    SYNC.run = null;
  });
  return SYNC.run;
}
async function syncRun() {
  if (STORE.off || devUid() !== UID) return;
  // the first run, and then every few minutes: is the account still open, and is there anything new
  // (and after a save without an answer: did it arrive? Until that is known nothing else is sent)
  if ((syncMeta().sent || Date.now() - SYNC.at > 300000) && !(await syncPull())) return;
  for (let i = 0; i < 5; i++) {
    if (STORE.t) flush();
    const was = syncMeta(),
      m = { ...was, dev: was.dev || newDev() };
    if (!m.me || m.me.terms !== ACC_TERMS) return;
    if (!syncDirty(m)) return syncState('ok');
    syncState('wait');
    const sent = syncStamp(JSON.parse(JSON.stringify(syncPart(S, m.me.minor))), m.base.sv, m.dev, Date.now());
    setMeta({ ...m, sent });
    const { data, error, status } = await sb.rpc('save_state', {
      p_data: sent,
      p_rev: m.rev,
      p_client: CLIENT_V,
    });
    if (STORE.off) return;
    if (error) {
      if (!status) return syncOff();
      SYNC.at = 0;
      if (error.code === 'NT001') return syncOld();
      if (error.code === '42501' && !(await syncPull())) return;
      return syncState('err');
    }
    if (data.ok) setMeta({ ...m, rev: data.rev, base: sent });
    else syncTake({ ...m, sent }, data);
  }
  syncSoon();
}
/* The server no longer takes saves of this version. Nothing is sent or joined; it stays on the device, and goes on after a
   reload, which comes by itself on the main lists (update.js). */
function syncOld() {
  const told = SYNC.st === 'old';
  SYNC.at = 0; // asked again each time
  syncState('old');
  if (!told) {
    toast(syncText());
    accDraw();
  }
  if (UPD.to) updApply();
  else updCheck(true);
  return false;
}
function syncOff() {
  syncState('off');
  syncSoon(30000);
  return false;
}
// ask the server for the account; false when there is nothing more to do now
async function syncPull() {
  const { data, error } = await sb.auth.getSession();
  if (error && !(error.status >= 400 && error.status < 500)) return syncOff();
  if (!data.session || data.session.user.id !== UID) return accLeave('ended');
  const r = await sb.rpc('load_me');
  if (STORE.off) return false;
  if (r.error) return r.status ? syncState('err') : syncOff();
  if (!r.data) return accLeave('ended'); // switched off, or signed out by the admin
  const m = syncMeta(),
    { data: state, rev, min, ...me } = r.data,
    was = m.me;
  if (min > CLIENT_V) return syncOld();
  SYNC.at = Date.now();
  setMeta({ ...m, me, sent: rev === m.rev ? undefined : m.sent });
  if (rev !== m.rev) syncTake(syncMeta(), { data: state, rev });
  else if (!same(was, me)) accDraw();
  return true;
}
// the server has a newer state: join it with this one
function syncTake(m, { data, rev }) {
  if (STORE.t) flush();
  const minor = m.me && m.me.minor,
    mine = JSON.parse(JSON.stringify(syncPart(S, minor)));
  const merged = syncJoin(m, mine, data),
    kept = syncPart(S, minor, true),
    was = S.gm;
  setMeta({ rev, base: data, me: m.me, dev: m.dev });
  S = Object.assign(JSON.parse(DEFAULTS), sanitize(merged).out, kept);
  playKeep(was); // a game in the middle goes on
  flush();
  accDraw();
}
// show the change, but never under someone's hands
function accDraw() {
  const a = document.activeElement;
  if ($('play') && playMid(PG.kind)) return;
  if (lesson.hidden && $('chat').hidden && !(a && a.matches('input,textarea,select'))) route();
}

/* ---------- signing in and out ---------- */
// returns '' and reloads the page, or what to tell the user
async function accLogin(name, pass) {
  const email = name.trim().toLowerCase() + ACC_DOMAIN;
  const { error } = await sb.auth.signInWithPassword({ email, password: ACC_PASS + pass });
  if (error) {
    if (error.status === 429) return 'יותר מדי ניסיונות. אפשר לנסות שוב בעוד כמה דקות.';
    if (error.status >= 400 && error.status < 500) return 'שם המשתמש או הסיסמה לא נכונים.';
    return 'אין חיבור כרגע. נסו שוב.';
  }
  const { data: me, error: e2 } = await sb.rpc('load_me');
  if (!me) {
    await sb.auth.signOut({ scope: 'local' });
    return e2 ? 'אין חיבור כרגע. נסו שוב.' : 'החשבון לא פעיל. אפשר לפנות למי שפתח לכם אותו.';
  }
  if (me.min > CLIENT_V) {
    await sb.auth.signOut({ scope: 'local' });
    return 'יש גרסה חדשה של נטו. צריך לרענן את הדף ולהיכנס שוב.';
  }
  await accOpenDoor();
  accEnter(me);
  return '';
}
function accEnter({ data, rev, min, ...me }) {
  // something this user did here before and never reached the server is joined now
  const key = 'neto-u-' + me.id,
    meta = readKey(metaKey(me.id)),
    left = isCut(meta) ? null : readKey(key);
  const state =
    left && meta
      ? {
          ...syncJoin(meta, syncPart(left, me.minor), data),
          ...syncPart(left, me.minor, true),
        }
      : noStamp(data);
  localStorage.setItem(key, JSON.stringify(state));
  localStorage.setItem(metaKey(me.id), JSON.stringify({ rev, base: data, me, dev: newDev() }));
  accGo(me.id);
}
function accGo(uid, why) {
  STORE.off = true;
  localStorage.setItem(DEV_KEY, JSON.stringify({ uid, lang: S.lang, theme: S.theme, why }));
  history.replaceState(null, '', location.pathname);
  location.reload();
}
// What is only on this device: a minor's budget and answers in tools, and class mode (SYNC_* in lib/sync.js)
const syncOnlyHere = (me) =>
  Object.keys(syncPart(S, me && me.minor, true)).some((k) => k !== 'lang' && k !== 'theme');
// Leave this account on this device. What was not sent yet is kept for the next sign-in, unless force. When the server
// ended the session (signed out from afar, 30 days) and not the user, what is only here is kept too: it has no other copy.
function accLeave(why, force) {
  if (STORE.t) flush();
  if (force || (!syncDirty() && !(why === 'ended' && syncOnlyHere(accMe()))))
    for (const k of [STORE_KEY, STORE_KEY + '-bad', metaKey(UID)]) localStorage.removeItem(k);
  localStorage.removeItem('neto-jobq');
  STORE.off = true;
  sb.auth
    .signOut({ scope: 'local' })
    .catch(() => {})
    .then(() => accGo(null, why));
  return false;
}
async function accSignOut() {
  await syncNow();
  await syncNow(); // the first may only have waited for a run that began before the last change
  if (STORE.off) return;
  if (SYNC.st === 'old' && syncDirty())
    return sheet({
      title: 'יש התקדמות שעוד לא נשמרה בחשבון',
      ok: 'רענון',
      body: `<p>${syncText()}</p>`,
      onOk: () => location.reload(),
    });
  if (!syncDirty()) {
    if (!syncOnlyHere(accMe())) return accLeave();
    return sheet({
      title: 'יש נתונים שנמצאים רק במכשיר הזה',
      danger: true,
      ok: 'יציאה ומחיקה מהמכשיר',
      body: '<p>התקציב, התשובות בכלים או נתוני הכיתה לא נשמרים בחשבון. ביציאה הם יימחקו מכאן. כדי לשמור אותם, אפשר קודם להכין גיבוי בהגדרות.</p>',
      onOk: () => accLeave(),
    });
  }
  sheet({
    title: 'יש התקדמות שעוד לא נשמרה בחשבון',
    danger: true,
    ok: 'יציאה בכל זאת',
    body: '<p>אין כרגע חיבור לשרת. מה שעוד לא נשלח יימחק מהמכשיר הזה. עדיף לנסות שוב כשיהיה חיבור.</p>',
    onOk: () => accLeave('', true),
  });
}

/* ---------- restoring a backup (pages/backup.js) ---------- */
// what a backup says about its account: whose, and what the server had when it was made
const accBackup = () => {
  const m = syncMeta();
  return { uid: UID, rev: m.rev, base: noStamp(m.base) };
};
/* Progress never goes from a file to the account: a copy of unsent progress may be sent by its own device too, and then it
   would count twice, and what a file lacks would be deleted for all devices. A backup of what the account already has gives
   back only what is kept on the device alone, and only where there is nothing else. Returns why nothing changed, or ''. */
async function accRestore({ data, sync }) {
  if (sync === undefined) return 'old';
  if (!isObj(sync) || typeof sync.uid !== 'string' || !Number.isInteger(sync.rev) || !isObj(sync.base))
    return 'bad';
  if (sync.uid !== UID) return 'other';
  SYNC.at = 0; // against what the server has now
  await syncNow();
  while (SYNC.run) await SYNC.run;
  const m = syncMeta(),
    minor = m.me && m.me.minor,
    file = JSON.parse(JSON.stringify(sanitize(data).out)),
    here = Object.entries(syncPart(file, minor, true)).filter(([k]) => k !== 'lang' && k !== 'theme');
  if (STORE.off) return 'off';
  if (SYNC.st !== 'ok') return 'off';
  if (syncDirty(m) || here.some(([k, v]) => own(S, k) && !same(S[k], v))) return 'work';
  if (sync.rev > m.rev) return 'bad';
  if (!same(syncPart(file, minor), sync.base)) return 'unsure';
  Object.assign(S, Object.fromEntries(here));
  save(true);
  return '';
}

if (sb && UID && isCut(readKey(metaKey(UID)))) {
  // start from the account's copy; the first sync joins it with an untouched state
  const old = readKey(metaKey(UID));
  localStorage.setItem(STORE_KEY, JSON.stringify({ lang: S.lang, theme: S.theme }));
  setMeta({ rev: 0, base: syncPart(JSON.parse(DEFAULTS), false), me: old.me });
  accGo(UID);
}
if (sb && UID) {
  STORE.saved = () => {
    if (syncDirty()) syncSoon();
  };
  addEventListener('online', () => syncNow());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || syncDirty()) syncNow();
    if (!document.hidden) updCheck();
  });
  // signed out or in in another tab
  addEventListener('storage', (e) => {
    if (e.key !== DEV_KEY || devUid() === UID) return;
    STORE.off = true;
    location.reload();
  });
}
