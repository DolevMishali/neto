// Lesson steps: which way a swipe goes, and the order answers are shown in. Pure functions, no DOM.
/* ===== lesson steps ===== */
// a finger moved dx, dy pixels: 1 = next card, -1 = previous card, 0 = not a swipe. The next card is on the
// side reading goes to, so in a right-to-left language it comes in from the left, with the finger moving right.
function swipeDir(dx, dy, rtl) {
  if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx > 0 === rtl ? 1 : -1;
}
const TF_O = T('', 1).o;
// a true/false question (made by T())
const isTF = (s) => s.o.length === 2 && s.o[0] === TF_O[0] && s.o[1] === TF_O[1];
// Fisher-Yates shuffle, in place
function mix(a, rnd = Math.random) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// A step with its answers in a random order, so the place of the right one says nothing. True/false keeps its
// usual order, and other steps come back as they are. The step in the lesson itself is not changed.
function mixOpts(s, rnd = Math.random) {
  if (!s.o || isTF(s)) return s;
  const p = mix(
    s.o.map((_, i) => i),
    rnd,
  );
  return { ...s, o: p.map((i) => s.o[i]), a: p.indexOf(s.a) };
}
