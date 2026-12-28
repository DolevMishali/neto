// Page: home.
/* ===== home ===== */
// the wordmark: "Neto" in every language but Hebrew; in Hebrew the brand, written with escapes so the build
// does not treat it as the word "net" and translate it
const BRAND = () => (document.documentElement.lang !== 'he' ? 'Neto' : 'נטו');
// one line of "what changed": label and value straight from RATES, with when it applies
// (ils: a plain-text amount in shekels that carries no ₪ of its own in RATES)
const newsRow = (k, ils) =>
  `<div class="kv"><span>${RATES[k].t}<small>${RATES[k].eff}</small></span><b>${rateTxt(k, RATES[k])}${ils ? ' ₪' : ''}</b></div>`;
// a list row: icon tile, title and subtitle, chevron
const lrow = (attrs, ic, tile, t, s) =>
  `<${attrs.startsWith('href') ? 'a' : 'button'} class="lrow" ${attrs}><span class="tile ${tile}">${SV(ic, 2)}</span><span class="lt"><b>${t}</b><small>${s}</small></span>${CHEV}</${attrs.startsWith('href') ? 'a' : 'button'}>`;
// under 18 (or a pupil who gave no age): teen lines in "what changed"
const isTeen = () => (S.age ? S.age < 18 : stList().includes('pupil'));
// the tax-refund deadline reminder: for employees and the self-employed from 24 (unknown age or status counts as yes)
const REFUND_AGE = 24;
const refundFor = () => {
  const st = stList();
  return (!S.age || S.age >= REFUND_AGE) && (!st.length || st.includes('emp') || st.includes('self'));
};
function home() {
  const next = recNext();
  const T = next && TOPICS[next.topic],
    pos = next && lessonPos(next);
  const recs = recTopics()
    .filter((t) => !next || t !== next.topic)
    .slice(0, 6);
  const gd = goalDone(),
    due = dueKeys().length,
    W = refundWindow(ilToday());
  app.innerHTML =
    fillRates(`<div class="topbar"><span class="brand">${LOGO}<span aria-hidden="true">${BRAND()}</span></span>
  <span class="tstat"><span class="streakc${gd ? ' goal' : ''}" role="img" aria-label="${S.streak} ימי רצף. ${gd ? 'היעד היומי הושלם' : 'היעד היומי: שיעור אחד'}">${SV('M12 22c4 0 7-2.8 7-7 0-4.6-4.2-7.2-5-12-2.6 2-4.5 4.8-4.5 7.6C8 9.4 7 8.3 6.6 7 5.6 8.6 5 10.6 5 13c0 5 3 9 7 9z', 2)}<b>${S.streak}</b></span><i aria-hidden="true"></i><span><b class="xpn">${S.xp}</b> נק׳</span></span></div>
 <div class="ph"><div><small>${greet()}</small><h1>מה לומדים היום?</h1></div></div>
 ${
   next
     ? noteHTML({
         tag: 'button',
         cls: 'hero',
         attrs: `data-go="${next.id}"`,
         cat: T.cat.id,
         k1: `${topicDone(next.topic) ? 'להמשיך מאיפה שעצרת' : 'השיעור הבא'} · ${T.cat.name}`,
         k2: `שיעור ${pos.i} מתוך ${pos.n}`,
         h: 'h2',
         title: next.name,
         sub: `${T.name}<br><span class="why">${whyTopic(next.topic)}</span>`,
         val: next.min,
         unit: 'דק׳',
         extra: `<span class="go"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${document.dir === 'rtl' ? 'M17 5v14L6 12z' : 'M7 5v14l11-7z'}"/></svg>${topicDone(next.topic) ? 'המשך' : 'בוא נתחיל'}</span>`,
       })
     : noteHTML({
         cat: 'save',
         cls: 'hero',
         k1: 'סיימת הכול',
         h: 'h2',
         title: 'כל השיעורים הושלמו',
         sub: 'שיעורים חדשים בדרך. בינתיים אפשר לחזור על כל שיעור.',
       })
 }
 ${
   W.soon && S.rfHide !== W.oldest && refundFor()
     ? `<div class="rfban"><a class="drow" href="#tool-refund"><span class="num" dir="ltr">${W.daysLeft}</span><span class="lt"><b>${W.daysLeft > 1 ? `ימים נשארו להחזר מס על ${W.oldest}` : `${rfDaysTxt(W.daysLeft)}: החזר מס על ${W.oldest}`}</b><small>השנה נסגרת ב-${W.lastDay}. בודקים בדקה אם כדאי להגיש בקשה.</small></span>${CHEV}</a><button class="rfx" data-rfhide="${W.oldest}" aria-label="הסתרת התזכורת">×</button></div>`
     : ''
 }
 <h2 class="lbl">הכסף שלי</h2>
 <div class="lines">
 ${lrow('href="#tool-money"', TI.refund, 'g', 'הכסף שלי על השולחן', S.mq && S.mq.length ? 'הרשימה שלך: מה שווה לבדוק' : 'שתי דקות של כן ולא, ומה שווה לבדוק')}
 ${lrow('href="#tool-slip"', TI.slip, '', 'בדיקת התלוש שלי', 'מעלים או מקלידים, ועוברים ביחד')}
 ${due ? lrow('data-review="1"', TI.review, '', 'חזרה חכמה', `${due === 1 ? 'שאלה אחת מחכה' : due + ' שאלות מחכות'} לחזרה היום`) : ''}
 </div>
 ${askHTML()}
 ${
   recs.length
     ? `<div class="sech"><h2 class="lbl">${S.age ? 'מומלץ לגיל ' + S.age : 'מומלץ בשבילך'}</h2><a href="#path">המסלול שלי</a></div>
 <div class="hscroll">${recs
   .map((t) => {
     const T = TOPICS[t],
       c = T.cat,
       ls = topicLs(t);
     return `<button class="rc" style="--c:${c.c};--n:${noteOf(c.id).n}" data-href="topic-${t}"><span class="ic">${SV(CATI[c.id])}</span><b>${T.name}</b><span>${ls.length} ${ls.length > 1 ? 'שיעורים' : 'שיעור'} · ${ls.reduce((a, l) => a + l.min, 0)} דק'</span></button>`;
   })
   .join('')}</div>`
     : ''
 }
 <section class="news" aria-labelledby="newsH"><h2 class="lbl" id="newsH">מה השתנה ב-{{VY}}</h2>
  ${
    isTeen()
      ? `${newsRow('youthHour16', 1)}${newsRow('youthHour17', 1)}${newsRow('youthHour18', 1)}${newsRow('drivingTestFee', 1)}`
      : `${newsRow('minWage')}
  <div class="kv"><span>מדרגת המס של ${Math.round(RATES.tax.v[2][1] * 100)}% חלה עד<small>${RATES.tax.eff}</small></span><b>כ-${nf0(RATES.tax.v[2][0])} ₪</b></div>
  ${newsRow('pensionExempt')}
  ${newsRow('prime')}`
  }
  <a class="srcs" href="#privacy">כל המספרים והמקורות שלהם</a>
 </section>
 <p class="disc">מידע כללי לצורכי לימוד, נכון ל{{V}}. זה לא ייעוץ פיננסי, פנסיוני או משפטי.</p>`);
  logoMotion(app);
  // the short game comes first on the page (play/play.js)
  app.querySelector('.topbar').insertAdjacentHTML('afterend', playSection());
  playDraw();
}
// hide the tax-refund deadline banner for this tax year
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rfhide]');
  if (!b) return;
  S.rfHide = +b.dataset.rfhide;
  save();
  home();
  focusBack();
});
