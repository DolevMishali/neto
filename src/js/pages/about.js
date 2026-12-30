// About: which version this is, and details to send when something is wrong. Nothing personal in them, and nothing is sent
// by itself. version.json lies next to the page (scripts/version.mjs) and is asked for only when the sheet opens.
async function aboutVersion() {
  try {
    const v = await (await fetch('version.json', { cache: 'no-cache' })).json();
    return isObj(v) && v.build === BUILD ? v : {}; // of another build: this page is older than the site
  } catch (e) {
    return {}; // no connection, or a place that serves the page alone
  }
}
const aboutRows = (v) => [
  ['גרסה', v.version || BUILD],
  ['מזהה', `${BUILD}${v.sha ? ' · ' + v.sha.slice(0, 7) : ''}`],
  ...(v.at ? [['נבנתה', new Date(v.at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC']] : []),
  ['נתונים רשמיים', RATES_V],
];
async function aboutSheet() {
  const rows = aboutRows(await aboutVersion());
  sheet({
    title: 'אודות נטו',
    ok: 'העתקת פרטים לדיווח',
    body: `<dl class="abl">${rows.map(([t, x]) => `<div><dt>${t}</dt><dd dir="ltr">${esc(x)}</dd></div>`).join('')}</dl><p class="mut">הפרטים לא כוללים שם, תשובות או התקדמות. שום דבר לא נשלח לבד.</p>`,
    onOk() {
      const text = [
        ...rows.map((r) => r.join(': ')),
        `lang: ${LANG}`,
        `screen: ${innerWidth}x${innerHeight}`,
        `browser: ${navigator.userAgent}`,
      ];
      const copied = navigator.clipboard
        ? navigator.clipboard.writeText(text.join('\n'))
        : Promise.reject(new Error('no clipboard'));
      copied.then(
        () => toast('הפרטים הועתקו'),
        () => toast('ההעתקה לא הצליחה. אפשר לצלם את המסך.'),
      );
    },
  });
}
app.addEventListener('click', (e) => {
  if (e.target.closest('[data-about]')) aboutSheet();
});
// the test site says so on every screen, so nobody takes it for the real one
if (ACCT && ACCT.staging)
  document.body.insertAdjacentHTML('beforeend', '<p class="testsite">אתר בדיקות · משתמשים מומצאים בלבד</p>');
