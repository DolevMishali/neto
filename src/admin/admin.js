// The admin page of the accounts build. Hebrew only, and a page of its own: nothing of it is in the app.
// Every rule is enforced in the database (supabase/migrations) and in the admin function; this page only asks.
// The session is kept for this tab only, so closing it signs the admin out.
const sb = window.supabase.createClient(ACC.url, ACC.key, {
  auth: { storage: sessionStorage, storageKey: 'neto-admin', detectSessionInUrl: false },
});
const CONSENT = '2027-01-01'; // version of the parental consent text
const $ = (id) => document.getElementById(id);
const app = $('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches
  ? 'dark'
  : 'light';

let USERS = [],
  FIND = '',
  undo = null;

const ERRORS = {
  bad_username: 'שם המשתמש צריך להיות באנגלית: אותיות קטנות, מספרים, נקודה או מקף. לפחות 2 תווים.',
  bad_password: 'הסיסמה צריכה להיות באורך 5 עד 60 תווים.',
  bad_input: 'חסר פרט, או שפרט ארוך מדי.',
  username_taken: 'שם המשתמש כבר תפוס.',
  name_mismatch: 'שם המשתמש שהוקלד לא תואם.',
  own_account: 'את חשבון האדמין משנים רק בלוח הבקרה של Supabase.',
  no_user: 'המשתמש כבר לא קיים.',
};
class Shown extends Error {}

function toast(msg, onUndo) {
  const t = $('toast');
  t.textContent = msg;
  undo = onUndo || null;
  if (undo) t.insertAdjacentHTML('beforeend', '<button data-undo="1">ביטול</button>');
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), undo ? 7000 : 3500);
}
/* ---------- asking the server ---------- */
async function rpc(fn, args) {
  const { data, error } = await sb.rpc(fn, args);
  if (!error) return data;
  if (error.code === '42501' || error.code === 'PGRST301')
    return signedOut('החיבור הסתיים. צריך להיכנס שוב.');
  if (/minor_needs_consent/.test(error.message))
    throw new Shown('חשבון של מי שמתחת לגיל 18 נפתח רק אחרי שרושמים אישור הורה.');
  throw new Shown('הפעולה לא הצליחה. נסו שוב.');
}
async function adminFn(body) {
  const { data, error } = await sb.functions.invoke('admin', { body });
  if (!error) return data;
  const r = error.context && error.context.json ? await error.context.json().catch(() => ({})) : {};
  if (r.error === 'not_allowed' || r.error === 'sign_in') return signedOut('החיבור הסתיים. צריך להיכנס שוב.');
  throw new Shown(ERRORS[r.error] || 'הפעולה לא הצליחה. נסו שוב.');
}
async function signedOut(msg) {
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  loginPage(msg);
  throw new Shown('');
}
// run an action with its button held, and show what went wrong next to the form (or in a toast)
async function run(btn, f) {
  const err = btn && btn.closest('form') && btn.closest('form').querySelector('.err');
  if (btn) btn.disabled = true;
  if (err) err.textContent = '';
  try {
    await f();
  } catch (e) {
    const msg = e instanceof Shown ? e.message : 'אין חיבור כרגע. נסו שוב.';
    if (!(e instanceof Shown)) console.error(e);
    if (msg && err && err.isConnected) err.textContent = msg;
    else if (msg) toast(msg);
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- signing in: password, then a code from an authenticator app ---------- */
const field = (id, label, attrs = '') =>
  `<label class="fld"><span>${label}</span><input id="${id}" ${attrs}></label>`;
const form = (id, body, ok) =>
  `<form class="tbox" id="${id}" novalidate>${body}<p class="err" role="alert"></p><button class="big-btn">${ok}</button></form>`;
function show(html) {
  app.innerHTML = html;
  scrollTo(0, 0);
  const h = app.querySelector('h1');
  if (h) {
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }
}
function loginPage(msg) {
  show(`<h1>ניהול נטו</h1>${msg ? `<p class="flagline">${esc(msg)}</p>` : '<p class="mut">הכניסה לאדמין בלבד.</p>'}
  ${form('in', field('inE', 'מייל', 'type="email" dir="ltr" autocomplete="username"') + field('inP', 'סיסמה', 'type="password" dir="ltr" autocomplete="current-password"'), 'כניסה')}`);
}
async function codePage() {
  const { data, error } = await sb.auth.mfa.listFactors();
  if (error) throw error;
  const code = field(
    'inC',
    'הקוד בן 6 הספרות',
    'inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr"',
  );
  if (data.totp.length)
    return show(`<h1>קוד מהאפליקציה</h1><p class="mut">פתחו את אפליקציית האימות והקלידו את הקוד של נטו.</p>
    ${form('code', `<input type="hidden" id="inF" value="${esc(data.totp[0].id)}">${code}`, 'אישור')}`);
  // first time: an unfinished attempt from before is removed, and a new one starts
  for (const f of data.all) if (f.status === 'unverified') await sb.auth.mfa.unenroll({ factorId: f.id });
  const n = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Neto admin' });
  if (n.error) throw n.error;
  show(`<h1>חיבור אפליקציית אימות</h1><p class="mut">פעם אחת בלבד. סרקו את הקוד עם Google Authenticator או אפליקציה דומה, והקלידו את 6 הספרות שמופיעות בה.</p>
  ${form(
    'code',
    `<img class="qr" alt="קוד QR לאפליקציית האימות" src="${esc(n.data.totp.qr_code)}">
    <p class="mut">אי אפשר לסרוק? הזינו באפליקציה את המפתח:</p><p class="key" dir="ltr">${esc(n.data.totp.secret)}</p>
    <input type="hidden" id="inF" value="${esc(n.data.id)}">${code}`,
    'חיבור',
  )}`);
}
async function start() {
  const { data } = await sb.auth.getSession();
  if (!data.session) return loginPage();
  const { data: level } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (level && level.currentLevel !== 'aal2') return codePage();
  if (!(await rpc('admin_check'))) return signedOut('אין לחשבון הזה גישה לניהול.');
  return usersPage();
}

/* ---------- pages ---------- */
const TABS = [
  ['users', 'משתמשים'],
  ['features', 'פיצ׳רים'],
  ['log', 'יומן'],
];
const tabs = (on) =>
  `<div class="top"><h1>ניהול נטו</h1><button class="smallbtn" data-out="1">יציאה</button></div>
  <nav class="tabs" aria-label="ניהול">${TABS.map(([k, t]) => `<button data-tab="${k}"${k === on ? ' aria-current="page"' : ''}>${t}</button>`).join('')}</nav>`;
const back = '<p><button class="smallbtn" data-tab="users">→ לכל המשתמשים</button></p>';
const dayOf = (d) =>
  d
    ? new Date(d).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' })
    : 'עוד לא';
const sw = (label, on, attrs) =>
  `<button class="tgl" role="switch" aria-checked="${on}" ${attrs}><span>${label}</span><span class="sw" aria-hidden="true"></span></button>`;

function rowsHTML() {
  const q = FIND.trim().toLowerCase();
  const list = USERS.filter(
    (u) => u.role !== 'admin' && (u.name + ' ' + u.username).toLowerCase().includes(q),
  );
  if (!list.length) return `<p class="mut">${q ? 'לא נמצאו משתמשים.' : 'עוד אין משתמשים.'}</p>`;
  return list
    .map(
      (u) => `<div class="usr"><button class="who${u.active ? '' : ' off'}" data-user="${u.id}">
    <b><bdi>${esc(u.name)}</bdi>${u.minor ? '<span class="tag">מתחת ל-18</span>' : ''}${u.active ? '' : `<span class="tag">${u.minor && !u.consentAt ? 'מחכה לאישור הורה' : 'מושבת'}</span>`}</b>
    <small><bdi>${esc(u.username)}</bdi> · כניסה אחרונה: ${dayOf(u.lastLogin)}<br>${u.lessons} שיעורים · ${u.xp} נקודות</small></button>
    <button class="swb" role="switch" aria-checked="${u.active}" aria-label="חשבון פעיל: ${esc(u.name)}" data-active="${u.id}"><span class="sw" aria-hidden="true"></span></button></div>`,
    )
    .join('');
}
async function usersPage() {
  USERS = await rpc('admin_users');
  const n = USERS.filter((u) => u.role !== 'admin');
  show(`${tabs('users')}
  <p class="mut">${n.length} משתמשים, ${n.filter((u) => u.active).length} פעילים</p>
  <div class="two"><button class="big-btn small" data-new="1">משתמש חדש</button><button class="big-btn small ghost" data-many="1">כמה יחד</button></div>
  <label class="fld" style="margin-top:14px"><span>חיפוש</span><input id="find" type="search" value="${esc(FIND)}"></label>
  <div id="rows">${rowsHTML()}</div>`);
}
// name, username and age group; u = null for a new user
const personForm = (u) =>
  field('uN', 'שם', `maxlength="80" value="${esc(u ? u.name : '')}"`) +
  (u
    ? ''
    : field(
        'uU',
        'שם משתמש באנגלית',
        'dir="ltr" autocapitalize="none" spellcheck="false" autocomplete="off" maxlength="30"',
      ) +
      field(
        'uP',
        'סיסמה, לפחות 5 תווים',
        'dir="ltr" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="60"',
      )) +
  `<label class="chk"><input type="checkbox" id="uM"${u && u.minor ? ' checked' : ''}><span>מתחת לגיל 18</span></label>
  <div id="uG"${u && u.minor ? '' : ' hidden'}>${field('uGn', 'שם ההורה שאישר', `maxlength="80" value="${esc(u && u.guardian)}"`)}
  <p class="mut">רושמים רק אחרי שההורה אישר בפועל. בלי שם הורה החשבון נשאר מושבת.${u && u.consentAt ? ` האישור נרשם ב-${dayOf(u.consentAt)}.` : ''}</p></div>`;
const personValues = () => ({
  name: $('uN').value,
  minor: $('uM').checked,
  guardian: $('uM').checked ? $('uGn').value.trim() || null : null,
});

function newPage() {
  show(`${back}<h1>משתמש חדש</h1>${form('new', personForm(null), 'יצירה')}`);
}
function manyPage() {
  show(`${back}<h1>כמה משתמשים יחד</h1><p class="mut">שם משתמש אחד בכל שורה, באנגלית. השם המלא יהיה זהה, ואפשר לשנות אותו אחר כך. מי שמתחת לגיל 18 מוסיפים ב"משתמש חדש".</p>
  ${form('many', `<label class="fld"><span>שמות משתמשים</span><textarea id="mU" rows="8" dir="ltr" autocapitalize="none" spellcheck="false"></textarea></label>${field('mP', 'סיסמה לכולם', 'dir="ltr" autocomplete="off" maxlength="60"')}`, 'יצירה')}<div id="mR" role="status"></div>`);
}
function readyHTML(u, p) {
  const text = `${location.origin}\nשם משתמש: ${u}\nסיסמה: ${p}`;
  return `<button class="big-btn ghost" data-copy="${esc(text)}">העתקת פרטי הכניסה</button>`;
}
async function userPage(id) {
  const u = USERS.find((x) => x.id === id);
  if (!u) return usersPage();
  const { days, features } = await rpc('admin_user', { p_user: id });
  const by = Object.fromEntries(days.map((d) => [d.day, d]));
  const bars = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.now() - (29 - i) * 864e5).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Jerusalem',
    });
    const n = by[d];
    return `<i class="${n ? 'on' : ''}" style="height:${n ? Math.min(56, 14 + n.lessons * 10) : 4}px"></i>`;
  }).join('');
  show(`${back}<h1><bdi>${esc(u.name)}</bdi></h1><p class="mut"><bdi>${esc(u.username)}</bdi> · ${u.active ? 'פעיל' : 'מושבת'}</p>
  <h2 class="lbl">התקדמות</h2>
  <div class="stats3"><div><b class="num">${u.lessons}</b><span>שיעורים</span></div><div><b class="num">${u.xp}</b><span>נקודות</span></div><div><b class="num">${u.streak}</b><span>ימי רצף</span></div></div>
  <div class="days" role="img" aria-label="${days.length} ימי פעילות ב-30 הימים האחרונים">${bars}</div>
  <p class="mut">${days.length} ימי פעילות ב-30 יום · ${u.tests} מבחנים · הצטרפות: ${dayOf(u.joined)} · כניסה אחרונה: ${dayOf(u.lastLogin)} · תנאים: ${u.terms ? 'אושרו' : 'עוד לא אושרו'}</p>
  <h2 class="lbl">פרטים</h2>${form('edit', personForm(u) + `<input type="hidden" id="uId" value="${id}">`, 'שמירה')}
  <h2 class="lbl">פיצ׳רים</h2>${features.map((f) => sw(esc(f.name), f.own ?? f.def, `data-feat="${esc(f.key)}" data-for="${id}" data-def="${f.def}"`)).join('')}
  <h2 class="lbl">סיסמה</h2>${form('pass', field('pP', 'סיסמה חדשה', 'dir="ltr" autocomplete="off" autocapitalize="none" maxlength="60"') + `<input type="hidden" id="pId" value="${id}">`, 'החלפת סיסמה')}
  <p class="mut">החלפת סיסמה גם מנתקת את המשתמש מכל המכשירים.</p>
  <div class="acts"><button class="big-btn ghost" data-kick="${id}">ניתוק מכל המכשירים</button></div>
  <h2 class="lbl">מחיקה</h2>${form('del', `<p class="mut">נמחקים החשבון, ההתקדמות וכל הנתונים. אי אפשר לשחזר. כדי לאשר, הקלידו את שם המשתמש: <b><bdi>${esc(u.username)}</bdi></b></p>${field('dU', 'שם משתמש', 'dir="ltr" autocomplete="off" autocapitalize="none" spellcheck="false"')}<input type="hidden" id="dId" value="${id}">`, 'מחיקה לצמיתות')}`);
  app.querySelector('#del .big-btn').classList.add('danger');
}
async function featuresPage() {
  const list = await rpc('admin_features');
  show(`${tabs('features')}<p class="mut">ברירת המחדל לכולם. אפשר לקבוע אחרת בכרטיס של כל משתמש.</p>
  ${list.map((f) => sw(esc(f.name), f.def, `data-feat="${esc(f.key)}"`)).join('')}`);
}
const ACTS = {
  create: 'נוצר חשבון',
  update: 'עודכנו פרטים',
  enable: 'החשבון הופעל',
  disable: 'החשבון הושבת',
  password: 'הוחלפה סיסמה',
  signout: 'ניתוק מכל המכשירים',
  delete: 'נמחק חשבון',
  feature: 'שונה פיצ׳ר',
};
async function logPage() {
  const list = await rpc('admin_log');
  show(
    `${tabs('log')}<p class="mut">50 הפעולות האחרונות.</p><ul class="log">${list
      .map((l) => {
        const f =
          l.action === 'feature'
            ? `: ${esc(l.detail.key)}, ${l.detail.on == null ? 'ברירת מחדל' : l.detail.on ? 'פעיל' : 'כבוי'}`
            : '';
        return `<li>${ACTS[l.action] || esc(l.action)}${f}<small>${l.target ? `<bdi>${esc(l.name || 'משתמש שנמחק')}</bdi>` : 'כולם'} · ${new Date(l.at).toLocaleString('he-IL')}</small></li>`;
      })
      .join('')}</ul>`,
  );
}

/* ---------- actions ---------- */
// What ends the session of a minor needs a second press: on a device that still runs the version of 27.12.2026 it
// deletes the budget and the answers in tools, which are on that device only.
let SURE = '';
function sure(id, act) {
  const u = USERS.find((x) => x.id === id);
  if (!u || !u.minor || SURE === act + id) {
    SURE = '';
    return true;
  }
  SURE = act + id;
  setTimeout(() => (SURE = ''), 15000);
  toast(
    'קטין/ה: במכשיר שעוד לא רוענן לגרסה החדשה, ניתוק מוחק תקציב ותשובות שאין להם עותק. אם כל המכשירים רועננו, לחצו שוב.',
  );
  return false;
}
async function setActive(id, on) {
  if (!on && !sure(id, 'off')) return;
  await rpc('admin_set_active', { p_user: id, p_active: on });
  const u = USERS.find((x) => x.id === id);
  u.active = on;
  const rows = $('rows');
  if (rows) rows.innerHTML = rowsHTML();
  toast(`${u.name}: ${on ? 'החשבון פעיל' : 'החשבון הושבת ונותק'}`, () => run(null, () => setActive(id, !on)));
  const b = app.querySelector(`[data-active="${id}"]`);
  if (b) b.focus();
}
const SUBMIT = {
  async in() {
    const { error } = await sb.auth.signInWithPassword({
      email: $('inE').value.trim(),
      password: $('inP').value,
    });
    if (error)
      throw new Shown(
        error.status === 429
          ? 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.'
          : error.status >= 400 && error.status < 500
            ? 'המייל או הסיסמה לא נכונים.'
            : 'אין חיבור כרגע. נסו שוב.',
      );
    await start();
  },
  async code() {
    const { error } = await sb.auth.mfa.challengeAndVerify({
      factorId: $('inF').value,
      code: $('inC').value.trim(),
    });
    if (error) throw new Shown('הקוד לא נכון או שפג תוקפו. נסו את הקוד הבא.');
    await start();
  },
  async new() {
    const v = personValues(),
      username = $('uU').value.trim().toLowerCase(),
      password = $('uP').value;
    await adminFn({
      action: 'create',
      ...v,
      name: v.name.trim() || username,
      username,
      password,
      consentVersion: CONSENT,
    });
    const wait = v.minor && !v.guardian;
    show(`${back}<h1>החשבון נוצר</h1><p>${wait ? 'החשבון מושבת עד שרושמים אישור הורה בכרטיס המשתמש.' : 'אפשר לשלוח את פרטי הכניסה.'}</p>
    <div class="acts">${wait ? '' : readyHTML(username, password)}<button class="big-btn" data-new="1">עוד משתמש</button></div>`);
  },
  async many() {
    const names = [
        ...new Set(
          $('mU')
            .value.toLowerCase()
            .split(/[\s,]+/)
            .filter(Boolean),
        ),
      ],
      password = $('mP').value;
    if (!names.length) throw new Shown('צריך לפחות שם אחד.');
    if (names.length > 50) throw new Shown('עד 50 משתמשים בכל פעם.');
    const failed = [];
    for (const [i, username] of names.entries()) {
      $('mR').textContent = `יוצר ${i + 1} מתוך ${names.length}…`;
      try {
        await adminFn({ action: 'create', username, name: username, password, minor: false });
      } catch (e) {
        if (e instanceof Shown && !e.message) throw e; // signed out
        failed.push([username, e instanceof Shown ? e.message : 'אין חיבור']);
      }
    }
    $('mU').value = failed.map((f) => f[0]).join('\n');
    $('mR').innerHTML =
      `<p><b>נוצרו ${names.length - failed.length} מתוך ${names.length}.</b></p>${failed.map(([u, m]) => `<p class="err"><bdi>${esc(u)}</bdi>: ${esc(m)}</p>`).join('')}`;
  },
  async edit() {
    const v = personValues(),
      id = $('uId').value;
    if (!v.name.trim()) throw new Shown('צריך שם.');
    await rpc('admin_update_profile', {
      p_user: id,
      p_name: v.name,
      p_minor: v.minor,
      p_guardian: v.guardian,
      p_consent_version: v.guardian ? CONSENT : null,
    });
    USERS = await rpc('admin_users');
    await userPage(id);
    const u = USERS.find((x) => x.id === id);
    toast(u.active ? 'נשמר' : 'נשמר. החשבון מושבת, ואפשר להפעיל אותו ברשימה.');
  },
  async pass() {
    const password = $('pP').value,
      id = $('pId').value;
    if (!sure(id, 'pass')) return;
    await adminFn({ action: 'password', id, password });
    $('pass').insertAdjacentHTML('beforeend', readyHTML(USERS.find((u) => u.id === id).username, password));
    toast('הסיסמה הוחלפה');
  },
  async del() {
    await adminFn({ action: 'delete', id: $('dId').value, username: $('dU').value });
    await usersPage();
    toast('החשבון נמחק');
  },
};
app.addEventListener('submit', (e) => {
  e.preventDefault();
  run(e.target.querySelector('.big-btn'), SUBMIT[e.target.id]);
});
app.addEventListener('input', (e) => {
  if (e.target.id === 'find') {
    FIND = e.target.value;
    $('rows').innerHTML = rowsHTML();
  }
  if (e.target.id === 'uM') $('uG').hidden = !e.target.checked;
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.undo && undo) {
    $('toast').classList.remove('on');
    undo();
  } else if (d.tab) run(b, { users: usersPage, features: featuresPage, log: logPage }[d.tab]);
  else if (d.out) run(null, () => signedOut(''));
  else if (d.new) newPage();
  else if (d.many) manyPage();
  else if (d.user) run(b, () => userPage(d.user));
  else if (d.active) run(b, () => setActive(d.active, b.getAttribute('aria-checked') !== 'true'));
  else if (d.kick)
    run(b, async () => {
      if (!sure(d.kick, 'kick')) return;
      await rpc('admin_sign_out', { p_user: d.kick });
      toast('המשתמש נותק מכל המכשירים');
    });
  else if (d.feat)
    run(b, async () => {
      const on = b.getAttribute('aria-checked') !== 'true';
      // the same as everybody's default: no exception is kept, so a later change of the default reaches this user
      const own = d.for && String(on) === d.def ? null : on;
      await rpc('admin_set_feature', { p_user: d.for || null, p_key: d.feat, p_on: own });
      b.setAttribute('aria-checked', on);
    });
  else if (d.copy)
    navigator.clipboard.writeText(d.copy).then(
      () => toast('הועתק. אפשר להדביק בהודעה.'),
      () => toast('ההעתקה לא הצליחה'),
    );
});
run(null, start);
