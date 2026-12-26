// When something breaks: an error screen for a page that fails to draw, and a short message for other errors.
// Nothing is sent anywhere; the error itself is only in the browser's console.
// A failure while the app is still starting is handled by the small script in the <head> of index.html (#fail).
let CRASH = null; // the error the error screen is showing
function crashPage(e) {
  CRASH = e;
  // throw it again outside the page code, so the console (and the e2e tests) still see it
  setTimeout(() => {
    throw e;
  });
  document.body.classList.remove('onb', 'reelm', 'clsboard');
  app.innerHTML = `<div class="empty crash" role="alert"><h1>משהו השתבש</h1><p>הדף הזה לא נפתח. ההתקדמות שלך שמורה במכשיר.</p></div>
 <button class="big-btn" data-crashgo="1" style="margin-top:14px">חזרה לדף הבית</button>
 <button class="big-btn ghost" data-backup="1" style="margin-top:10px">שמירת גיבוי</button>`;
  setTab(location.hash.slice(1));
  window.scrollTo(0, 0);
}
app.addEventListener('click', (e) => {
  if (!e.target.closest('[data-crashgo]')) return;
  if (location.hash && location.hash !== '#') location.hash = '';
  else location.reload(); // the home page itself failed: start again
});
// an error in a tap or in the background: the screen may no longer respond, so say what to do
const errToast = () => toast('משהו השתבש. אם משהו לא מגיב, רעננו את הדף.');
addEventListener('error', (e) => {
  if (window.NETO && e.error && e.error !== CRASH) errToast();
});
addEventListener('unhandledrejection', (e) => {
  // the browser rejects on its own in ordinary cases (a video paused before it started): those are DOMExceptions
  if (e.reason instanceof Error && !(e.reason instanceof DOMException)) errToast();
});
