// Bottom tab bar.
/* ===== tab bar ===== */
function setTab(h) {
  const tab = !h
    ? 'home'
    : h === 'learn' || h === 'path' || h.startsWith('cat-') || h.startsWith('topic-') || h === 'tool-gloss'
      ? 'learn'
      : h.startsWith('tool')
        ? 'tools'
        : ['profile', 'settings', 'a11y', 'privacy', 'terms'].includes(h)
          ? 'profile'
          : h === 'reels'
            ? 'reels'
            : 'home';
  document.querySelectorAll('#tabbar a').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}
