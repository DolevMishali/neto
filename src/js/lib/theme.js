// Light/dark theme. S.theme is the user's choice: 'dark', 'light' or 'auto' (follow the device).
// The splash and the app use the same value; the small script in the <head> of index.html applies it
// before the first paint, so the page never flashes the other colour.
const THEME_MQ = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
const THEME_BAR = { dark: '#0e1020', light: '#f6f7fb' };
function themeNow() {
  if (S.theme === 'dark' || S.theme === 'light') return S.theme;
  return THEME_MQ && THEME_MQ.matches ? 'light' : 'dark';
}
function applyTheme() {
  const t = themeNow();
  document.documentElement.dataset.theme = t;
  const bar = document.querySelector('meta[name=theme-color]');
  if (bar) bar.content = THEME_BAR[t];
  try {
    window.NetoNative && NetoNative.setTheme(t);
  } catch (e) {}
}
applyTheme();
// 'auto' follows the device live, also when it switches while the app is open
if (THEME_MQ && THEME_MQ.addEventListener)
  THEME_MQ.addEventListener('change', () => {
    if (S.theme !== 'dark' && S.theme !== 'light') applyTheme();
  });
