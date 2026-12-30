// Accounts: the sign-in screen, the first-time notice, and the account part of the profile page.
// The two screens are always dark, like a vault, whatever the theme (.door in styles.css).
const ACI = {
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.500c.8-4 3.7-6 7.5-6s6.7 2 7.5 6',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  eye: 'M2.5 12C5 7.5 8.3 5.5 12 5.500s7 2 9.5 6.500c-2.5 4.5-5.8 6.5-9.5 6.500s-7-2-9.5-6.500zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff:
    'M4 4l16 16M9.9 5.700A9 9 0 0 1 12 5.500c3.7 0 7 2 9.5 6.500a17 17 0 0 1-2.7 3.600M6.3 7.200A15 15 0 0 0 2.5 12c2.5 4.5 5.8 6.5 9.5 6.5 1.5 0 2.9-.3 4.2-1M9.9 9.900a3 3 0 0 0 4.2 4.2',
};
const accShell = (html, cls = '') =>
  `<section class="acc door ${cls}"><div class="dtop"><button class="dlang" data-acclang="1" aria-haspopup="dialog"><span>בחירת שפה</span>${SV(ACI.globe, 1.8)}</button></div>${html}
 <p class="dfoot"><a href="#terms">תנאי שימוש ופרטיות</a><a href="#a11y">הצהרת נגישות</a></p></section>`;
// a fan of banknotes, each a thing Neto teaches, that opens from behind the logo (decoration only)
const accFan = () =>
  `<div class="fan" aria-hidden="true">${[
    ['work', 'תלוש'],
    ['home', 'דירה'],
    ['save', 'חיסכון'],
    ['rights', 'זכויות'],
    ['daily', 'תקציב'],
  ]
    .map(
      ([c, t], i) =>
        `<span class="fn" style="--n:${noteOf(c).n};--i:${i - 2};--o:${Math.abs(i - 2)}"><b>${t}</b><i>₪</i></span>`,
    )
    .join('')}<span class="fglow"></span><span class="flogo">${LOGO}</span></div>`;
// What is typed in tools goes to the account (not in the public app, and not for a minor)
const accSaves = () => {
  const me = ACCT && accMe();
  return !!me && !me.minor;
};
/* ---------- features the admin can switch ---------- */
// This only hides screens: the code of the app is public. A feature that needs a server must be checked there too.
const featOn = (key) => {
  const me = ACCT && accMe();
  return !me || !me.features || me.features[key] !== false;
};
// hide every way into a feature that is off, wherever a page links to it
function accFeatures() {
  const me = accMe(),
    off = Object.keys((me && me.features) || {}).filter((k) => /^[a-z-]+$/.test(k) && !featOn(k));
  let st = document.getElementById('accOff');
  if (!st) {
    st = document.createElement('style');
    st.id = 'accOff';
    document.head.appendChild(st);
  }
  const more = {
    reels: ',[data-reelgo]',
    class: ',[data-clsmode],[data-clsjoin],#setClass',
  };
  st.textContent = off
    .map((k) => `[href="#${k}"],[data-href="${k}"]${more[k] || ''}{display:none!important}`)
    .join('\n');
}
// Called before every screen: draws what must come before the app, and says whether it did.
function accGate(h) {
  const inside = sb && UID && !STORE.mem,
    me = accMe();
  if (inside && me && me.terms === ACC_TERMS) return false;
  document.body.classList.add('onb');
  document.body.classList.remove('reelm');
  if (['a11y', 'privacy', 'terms'].includes(h)) return false;
  const blocked = !sb || STORE.mem,
    form = !blocked && !(inside && me);
  app.innerHTML = accShell(blocked ? accBlocked() : form ? accForm() : accNotice(me), form ? 'wide' : '');
  logoMotion(app);
  window.scrollTo(0, 0);
  return true;
}
const accBlocked = () =>
  `<h1>אי אפשר להיכנס מהדפדפן הזה</h1><p>הדפדפן חוסם שמירה, או שחלק מהאפליקציה לא נטען. נסו לרענן, או לפתוח בדפדפן אחר ולא בגלישה פרטית.</p>`;
const accForm = () =>
  `<div class="dgrid"><div class="dhero">${accFan()}<h1>הכסף שלך, בשפה ברורה</h1><p>שיעורים של 3 דקות, וכלים שעובדים בשבילך.</p></div>
 <form class="dform" id="accIn" novalidate>
  ${devRead().why === 'ended' ? `<p class="flagline">${SV(FLAG.warn, 2.2)}<span>החיבור לחשבון הסתיים. צריך להיכנס שוב.</span></p>` : ''}
  <label class="dfl" for="accU">שם משתמש</label>
  <div class="din">${SV(ACI.user, 1.8)}<input id="accU" dir="ltr" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" aria-describedby="accErr"></div>
  <label class="dfl" for="accP">סיסמה</label>
  <div class="din">${SV(ACI.lock, 1.8)}<input id="accP" type="password" dir="ltr" autocomplete="current-password" autocapitalize="none" enterkeyhint="go" aria-describedby="accErr"><button type="button" class="deye" data-accshow="1" aria-label="הצגת הסיסמה" aria-pressed="false">${SV(ACI.eye, 1.8)}</button></div>
  <p class="err" id="accErr" role="alert"></p>
  <button class="big-btn">כניסה</button>
  <p class="dhelp">שכחתם את הסיסמה, או שאין לכם חשבון? פנו למי שהזמין אתכם.</p>
 </form></div>`;
const accNotice = (me) =>
  `<div class="dmark" aria-hidden="true">${LOGO}</div><h1><bdi>${esc(me.name)}</bdi>, לפני שמתחילים</h1>
 <ul class="accli">
  ${me.minor ? '<li>ההתקדמות נשמרת בחשבון שלך, בשרת באירופה, כדי שאפשר יהיה להמשיך מכל מכשיר.</li><li>התקציב והתשובות בכלים נשארים רק במכשיר הזה.</li>' : '<li>ההתקדמות והתשובות בכלים נשמרות בחשבון שלך, בשרת באירופה, כדי שאפשר יהיה להמשיך מכל מכשיר.</li>'}
  <li>מסך הניהול מציג למי שמנהל את נטו שיעורים, נקודות וימי פעילות. הוא לא מציג תקציב או תשובות בכלים, אבל למפעיל השירות יש גישה טכנית למסד הנתונים.</li>
  <li>תלוש שמעלים נקרא רק במכשיר ולא נשלח.</li>
  <li>המידע כללי ואינו ייעוץ פיננסי, מיסויי או משפטי.</li>
 </ul>
 <p class="err" id="accErr" role="alert"></p>
 <button class="big-btn" data-accok="1">הבנתי ומאשר/ת</button>
 <button class="big-btn ghost" data-accout="1">יציאה</button>`;
// the way in after the right password: the notes fold back into the logo, then the page loads the account
function accOpenDoor() {
  const d = app.querySelector('.door');
  if (!d || REDUCE()) return Promise.resolve();
  d.classList.add('open');
  return new Promise((r) => setTimeout(r, 620));
}
function accLangSheet() {
  sheet({
    title: 'בחירת שפה',
    body: `<div class="dlangs">${LANG_NAMES.map(([k, t]) => `<button data-setlang="${k}" lang="${k}"${k === LANG ? ' aria-current="true"' : ''}><span>${t}</span>${k === LANG ? SV('M5 12l5 5 9-10', 2.4) : ''}</button>`).join('')}</div>`,
  });
}
const accProfile = () => {
  const me = accMe();
  if (!me) return '';
  return `<h2 class="lbl" id="accH">החשבון שלי</h2>
 <p class="mut"><b><bdi>${esc(me.name)}</bdi></b><br><span id="accSt" role="status">${syncText()}</span></p>
 ${SYNC.st === 'old' ? `<button class="rowlink" data-accnew="1"><span>רענון לגרסה החדשה</span>${CHEV}</button>` : ''}
 <button class="rowlink" data-accpw="1"><span>שינוי סיסמה</span>${CHEV}</button>
 <button class="rowlink" data-accbug="1"><span>דיווח על בעיה</span>${CHEV}</button>
 <button class="rowlink" data-accout="1"><span>יציאה מהחשבון</span>${CHEV}</button>`;
};
// the parts of the privacy pages that differ from the public app; keep them true to what the code does
const accData = () =>
  `מי שמנהל את נטו פותח לך חשבון עם שם משתמש וסיסמה. בחשבון נשמרים השם, ההתקדמות, הגיל, המצב התעסוקתי ותחומי העניין, וגם התקציב והתשובות בכלים. הם נמצאים אצל ספק השרתים Supabase, בפרנקפורט שבגרמניה.</p><p>בחשבון של מי שמתחת לגיל 18, התקציב והתשובות בכלים נשארים רק במכשיר.</p><p>מסך הניהול מציג שיעורים, נקודות, ימי פעילות וכניסה אחרונה. הוא לא מציג את הגיל, התקציב או התשובות. למפעיל נטו יש גישה טכנית למסד הנתונים.</p><p>תלוש שמעלים נקרא במכשיר ולא נשלח לשום מקום. עותק של הנתונים אפשר לשמור בפרופיל, ב"שמירת גיבוי". כדי למחוק את החשבון וכל מה שבו, פונים למפעיל נטו.`;
const accHosts = () =>
  `• האתר שמארח את נטו (Cloudflare) וספק השרתים (Supabase) מקבלים את הפרטים הרגילים שכל דפדפן שולח, כמו כתובת IP.`;
// a ready message for whoever runs the pilot; nothing is sent by itself
function accBug() {
  const text = [
    'נטו, דיווח על בעיה',
    'מה קרה:',
    `משתמש/ת: ${accMe().name}`,
    `גרסה: ${BUILD}, ${LANG}`,
    `מסך: ${innerWidth}x${innerHeight}`,
    `דפדפן: ${navigator.userAgent}`,
  ].join('\n');
  const copied = navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject();
  copied.then(
    () => toast('הפרטים הועתקו. הדביקו אותם בהודעה למי שהזמין אתכם.'),
    () => toast('ההעתקה לא הצליחה. צלמו מסך ושלחו למי שהזמין אתכם.'),
  );
}

async function accSubmit(form) {
  const err = $('accErr'),
    btn = form.querySelector('.big-btn'),
    u = $('accU').value,
    p = $('accP').value;
  if (btn.disabled) return;
  if (!u.trim() || !p) {
    err.textContent = 'צריך שם משתמש וסיסמה.';
    $(u.trim() ? 'accP' : 'accU').focus();
    return;
  }
  err.textContent = '';
  btn.disabled = true;
  btn.textContent = 'רגע…';
  const msg = await accLogin(u, p).catch(() => 'אין חיבור כרגע. נסו שוב.');
  if (!msg) return; // the page is reloading
  err.textContent = msg;
  form.classList.remove('nope');
  void form.offsetWidth; // restart the shake
  form.classList.add('nope');
  btn.disabled = false;
  btn.textContent = 'כניסה';
  $('accP').focus();
}
async function accAccept(btn) {
  btn.disabled = true;
  const { error } = await sb.rpc('accept_terms', { p_version: ACC_TERMS });
  if (error) {
    btn.disabled = false;
    $('accErr').textContent = 'אין חיבור כרגע. נסו שוב.';
    return;
  }
  const m = syncMeta();
  setMeta({ ...m, me: { ...m.me, terms: ACC_TERMS } });
  document.body.classList.remove('onb');
  route();
  syncNow();
}
let accNew = ''; // the text in the new-password sheet, which is gone by the time it is used
function accPassword() {
  accNew = '';
  sheet({
    title: 'שינוי סיסמה',
    ok: 'שמירה',
    body: '<label class="fld"><span class="flab">סיסמה חדשה, לפחות 5 תווים</span><input id="accN" dir="ltr" autocomplete="new-password" autocapitalize="none" spellcheck="false" maxlength="60"></label>',
    onOk: async () => {
      if (accNew.length < 5) return toast('הסיסמה קצרה מדי. שום דבר לא השתנה.');
      const { error } = await sb.auth.updateUser({ password: ACC_PASS + accNew });
      accNew = '';
      if (error && error.code !== 'same_password') return toast('הסיסמה לא הוחלפה. נסו שוב.');
      sb.auth.signOut({ scope: 'others' }).catch(() => {}); // other devices must use the new one
      toast('הסיסמה הוחלפה');
    },
  });
}
if (ACCT) {
  app.addEventListener('submit', (e) => {
    if (e.target.id !== 'accIn') return;
    e.preventDefault();
    accSubmit(e.target);
  });
  app.addEventListener('click', (e) => {
    const show = e.target.closest('[data-accshow]'),
      ok = e.target.closest('[data-accok]');
    if (show) {
      /** @type {any} */
      const f = $('accP');
      const on = f.type === 'password';
      f.type = on ? 'text' : 'password';
      show.setAttribute('aria-pressed', on);
      show.innerHTML = SV(on ? ACI.eyeOff : ACI.eye, 1.8);
    } else if (ok) accAccept(ok);
    else if (e.target.closest('[data-acclang]')) accLangSheet();
    else if (e.target.closest('[data-accpw]')) accPassword();
    else if (e.target.closest('[data-accbug]')) accBug();
    else if (e.target.closest('[data-accnew]')) location.reload();
    else if (e.target.closest('[data-accout]')) accSignOut();
  });
  // the sheet lives outside #app
  document.addEventListener('click', (e) => {
    const l = e.target.closest('[data-setlang]');
    if (l) setLang(l.dataset.setlang);
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'accN') accNew = e.target.value;
  });
}
