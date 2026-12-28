// Lesson finish screen: XP, streak day, confetti and the related tool (TOOLFOR).
const TOOLFOR = {
  payslip: 'slip',
  tax: 'refund',
  yearly: 'refund',
  budget: 'budget',
  mortgage: 'mortgage',
  buyproc: 'mortgage',
  buy: 'mortgage',
  pension: 'retire',
  compound: 'invest',
  gemel: 'invest',
  kaspit: 'invest',
  kolzchut: 'rights',
  lifeev: 'rights',
  newjob: 'jobq',
  leaving: 'rights',
  scams: 'scam',
};
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return '';
  const C = ['var(--xp)', 'var(--save)', 'var(--work)', 'var(--home)', 'var(--rights)', 'var(--daily)'];
  let h = '';
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2,
      r = 90 + Math.random() * 120;
    h += `<i style="background:${C[i % 6]};--dx:${Math.round(Math.cos(a) * r)}px;--dy:${Math.round(Math.sin(a) * r - 60)}px;--r:${Math.round(Math.random() * 540)}deg;animation-delay:${Math.round(Math.random() * 120)}ms"></i>`;
  }
  return `<div class="conf" aria-hidden="true">${h}</div>`;
}
// the finish stamp: points earned, inside a ring like a bank stamp (decorative ring text)
const stamp = (gain) =>
  `<svg class="stamp" viewBox="0 0 230 230" role="img" aria-label="${gain} נקודות"><defs><path id="stRing" d="M115 115m-86 0a86 86 0 1 1 172 0a86 86 0 1 1-172 0"/></defs><circle cx="115" cy="115" r="108" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="115" cy="115" r="98" fill="none" stroke="currentColor" stroke-width="1"/><circle cx="115" cy="115" r="74" fill="currentColor"/><text font-size="11" letter-spacing="3" fill="currentColor" direction="ltr" aria-hidden="true"><textPath href="#stRing">NETO · LESSON COMPLETE · NETO · LESSON COMPLETE ·</textPath></text><text x="115" y="122" text-anchor="middle" direction="ltr" class="sv">+${gain}</text><text x="115" y="150" text-anchor="middle" class="su">נקודות</text></svg>`;
function trackDay() {
  const t = day();
  S.days = S.days || [];
  if (!S.days.includes(t)) {
    S.days.push(t);
    S.days = S.days.slice(-30);
  }
}

function finish() {
  if (L.preview) {
    closeLesson();
    toast('זו הייתה הצצה לשיעור. הנקודות נצברות כשמגיעים אליו לפי הסדר.');
    return;
  }
  if (L.l.ctest) return clsTestFinish();
  if (L.l.utest) return examFinish();
  const l = L.l,
    score = L.qs ? Math.round((100 * (L.qs - L.firstWrong.size)) / L.qs) : 100;
  const first = S.done[l.id] == null;
  const gain = first ? 10 + (score === 100 ? 5 : 0) : 3;
  const lv0 = level(),
    g0 = goalDone();
  S.done[l.id] = Math.max(score, S.done[l.id] || 0);
  clsLessonDone(l.id, score);
  S.xp += gain;
  const t = day();
  if (S.last !== t) {
    S.streak = S.last === yest() ? S.streak + 1 : 1;
    S.last = t;
  }
  trackDay();
  const lv1 = level(),
    fa = checkAch(l.id === 'review-0' ? 'review' : null);
  save(true);
  header();
  const wins = [
    lv1.n > lv0.n ? ['lv', 'עלית לרמה ' + lv1.n] : null,
    !g0 && goalDone() ? ['goal', 'היעד היומי הושלם'] : null,
    ...fa.map((a) => ['ach', 'הישג חדש: ' + a[1]]),
  ].filter(Boolean);
  // the opening guess against the answer at the end; answered wrong at the end, it is saved for review
  const lastQ = L.guess && L.steps.find((s) => s.last),
    gl = !lastQ
      ? ''
      : L.firstWrong.has(lastQ.q)
        ? 'השאלה מהפתיחה עדיין מבלבלת. היא נשמרה לחזרה חכמה.'
        : L.guess.ok
          ? 'ניחשתם נכון כבר בפתיחה, ובסוף עניתם נכון שוב.'
          : L.guess.o
            ? `בפתיחה ניחשתם: <b>${L.guess.o}</b>. עכשיו עניתם נכון.`
            : 'בפתיחה ניחשתם אחרת. עכשיו עניתם נכון.';
  const lvFrom = lv1.n > lv0.n ? 0 : lv0.pct / 100;
  segDraw(1);
  lesson.classList.add('noTap');
  foot.className = 'lf';
  fb.innerHTML = '';
  buzz([20, 40, 20, 40, 60]);
  // the topic's last lesson done: its test is next, until it is passed
  const ex = !clsOn() && examDue(l.topic) ? examLesson(l.topic) : null,
    nx = clsSt()
      ? clsNext(l)
      : TOPICS[l.topic].lessons.slice(l.i + 1).find((x) => fitsAge(x, S.age)) ||
        ex ||
        (L.l.id.startsWith('review') || L.l.id.startsWith('mine') ? null : recNext()),
    tl = !clsOn() && TOOLFOR[l.topic],
    tt =
      tl &&
      (TOOLS().find((x) => x[0] === tl) ||
        (tl === 'slip'
          ? ['slip', 'בדיקת התלוש שלי', 'מעלים או מקלידים, ועוברים ביחד']
          : tl === 'jobq'
            ? ['jobq', '10 שאלות לפני עבודה חדשה', 'מה לשאול לפני שחותמים']
            : null));
  box.innerHTML = `<div class="done2">${confetti()}${stamp(gain)}<small>השיעור הושלם</small><h2>${l.name}</h2>
  ${gl ? `<p class="gline">${gl}</p>` : ''}
  <div class="stats3"><div><b class="num" dir="ltr">${L.qs ? `${L.qs - L.firstWrong.size}/${L.qs}` : '—'}</b><span>תשובות נכונות בפעם הראשונה</span></div><div><b class="num"><span data-count="${score}" data-suf="%">0%</span></b><span>דיוק</span></div><div><b class="num f">${S.streak}</b><span>ימי רצף</span></div></div>
  <div class="lvrow"><span>רמה ${lv1.n}</span><span class="lvbar" role="progressbar" aria-label="התקדמות לרמה הבאה" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${lv1.pct}" style="--from:${lvFrom};--to:${lv1.pct / 100}"><i></i></span></div>
  ${wins.length ? `<ul class="wins">${wins.map(([k, w], i) => `<li class="w-${k}" style="--i:${i}">${SV(k === 'lv' ? 'M12 19V5M5 12l7-7 7 7' : k === 'goal' ? 'M5 12l5 5 9-10' : 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z', 2.4)}${w}</li>`).join('')}</ul>` : ''}
  ${score < 60 && !/^(review|mine)/.test(l.id) ? `<p class="hint">השאלות שהיו קשות נשמרו לחזרה חכמה. אפשר לחזור עליהן כבר היום.</p>` : ''}
  ${tt ? `<a class="nextt" href="#tool-${tt[0]}" data-closeto="1"><span class="ic" style="color:var(--save)">${SV(TI[tt[0]])}</span><span style="flex:1"><small>נסו את זה על המספרים שלכם</small><b style="display:block">${tt[1]}</b></span>${CHEV}</a>` : ''}
  ${nx ? `<div class="nextr"><i style="background:${noteOf(TOPICS[nx.topic].cat.id).n}" aria-hidden="true"></i><span><small>הבא בתור</small><b>${nx.name}</b></span><span class="mut">${nx.min} דק׳</span></div>` : ''}</div>`;
  countUp(box);
  act.textContent = nx ? (nx.utest ? 'למבחן' : 'לשיעור הבא') : 'סיום';
  act.disabled = false;
  L.phase = 'end';
  L.next = nx && (nx.utest ? 'exam:' + nx.utest : nx.id);
  focusCard();
}
