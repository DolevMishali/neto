// A page that stays open for days goes on with the version it was opened with (accounts build only). When it is looked at
// again, it asks the site which version is up, and moves to it by a reload, only where nothing is lost by one.
const UPD = { at: Date.now(), to: '' };
const UPD_KEY = 'neto-upd'; // the version already tried in this tab, so a copy stuck in a cache can't cause a loop
async function updCheck(force) {
  if (!ACCT || !UID || (!force && Date.now() - UPD.at < 600000)) return updApply();
  UPD.at = Date.now();
  try {
    const r = await fetch(location.pathname, { cache: 'no-cache' });
    const m = r.ok && (await r.text()).match(/\bBUILD='([0-9a-f]{12})'/);
    UPD.to = m && m[1] !== BUILD ? m[1] : '';
  } catch (e) {} // no connection: next time
  updApply();
}
// The main lists hold nothing that is not saved. Lessons, games, tools (typed numbers, a payslip that was read), class
// mode, the first steps and open sheets do, or may: there it waits for the next visit to one of the lists.
const updSafe = () =>
  ['', 'learn', 'tools', 'profile'].includes(location.hash.slice(1)) &&
  lesson.hidden &&
  $('chat').hidden &&
  !document.querySelector('.sheetbg') &&
  !['onb', 'clsm', 'clsboard'].some((c) => document.body.classList.contains(c)) &&
  ![...app.querySelectorAll('input,textarea')].some((e) => e === document.activeElement);
function updApply() {
  if (!UPD.to || !updSafe()) return;
  if (STORE.t) flush();
  if (STORE.mem || STORE.off || STORE.t) return; // only what is stored on the device survives a reload
  try {
    if (sessionStorage.getItem(UPD_KEY) === UPD.to) return;
    sessionStorage.setItem(UPD_KEY, UPD.to);
  } catch (e) {
    return;
  }
  location.reload(); // a save on its way is asked about on the next start (sent in client.js)
}
if (ACCT && UID) addEventListener('hashchange', () => updCheck());
