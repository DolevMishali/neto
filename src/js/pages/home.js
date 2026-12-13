// Page: home.
/* ===== home ===== */
// one row of the "what changed" box, straight from RATES (value, and when it applies)
const newsRow = (k) =>
  `<div class="kv"><span>${RATES[k].t}<small>${RATES[k].eff}</small></span><b>${rateTxt(k, RATES[k])}</b></div>`;
function home() {
  const next = recNext();
  const T = next && TOPICS[next.topic],
    pos = next ? T.lessons.indexOf(next) : 0,
    pct = next ? Math.round((100 * topicDone(next.topic)) / T.lessons.length) : 100;
  const recs = recTopics()
    .filter((t) => !next || t !== next.topic)
    .slice(0, 6);
  const gd = goalDone(),
    due = dueKeys().length,
    W = refundWindow(ilToday());
  app.innerHTML = `<div class="ph"><div><small>${greet()}</small><h1>מה לומדים היום?</h1></div>
  <span class="streakc${gd ? ' goal' : ''}" role="img" aria-label="${S.streak} ימי רצף. ${gd ? 'היעד היומי הושלם' : 'היעד היומי: שיעור אחד'}">${SV('M12 22c4 0 7-2.8 7-7 0-4.6-4.2-7.2-5-12-2.6 2-4.5 4.8-4.5 7.6C8 9.4 7 8.3 6.6 7 5.6 8.6 5 10.6 5 13c0 5 3 9 7 9z', 2.2)}${S.streak} ${S.streak === 1 ? 'יום' : 'ימים'}</span></div>
 ${
   W.soon && S.rfHide !== W.oldest
     ? `<div class="rfban"><a class="rowlink rvdue" href="#tool-refund"><span class="ic">${SV('M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 2.2)}</span><span style="flex:1"><b>עד ${W.lastDay}: החזר מס על ${W.oldest}</b><small>${rfDaysTxt(W.daysLeft)}. בודקים בדקה אם כדאי להגיש בקשה.</small></span></a><button class="rfx" data-rfhide="${W.oldest}" aria-label="הסתרת התזכורת">×</button></div>`
     : ''
 }
 ${
   next
     ? `<button class="hero2" data-go="${next.id}">
   <span class="r1"><span class="pill">${topicDone(next.topic) ? 'להמשיך מאיפה שעצרת' : 'השיעור הבא שלך'}</span><span>${T.name} · שיעור ${pos + 1} מתוך ${T.lessons.length}</span></span>
   <span class="r2"><span style="flex:1"><h2>${next.name}</h2><p>${T.desc}</p><small class="why">${whyTopic(next.topic)}</small></span><span class="ringp" style="--p:${pct}%" aria-hidden="true"><b>${topicDone(next.topic)}/${T.lessons.length}</b></span></span>
   <span class="go"><svg viewBox="0 0 24 24" fill="#1a1400" aria-hidden="true"><path d="${document.dir === 'rtl' ? 'M17 5v14L6 12z' : 'M7 5v14l11-7z'}"/></svg>${topicDone(next.topic) ? 'המשך' : 'בוא נתחיל'} · ${next.min} דק'</span>
  </button>`
     : `<div class="hero2"><span class="pill">סיימת הכול</span><h2>כל השיעורים הושלמו</h2><p>שיעורים חדשים בדרך. בינתיים אפשר לחזור על כל שיעור.</p></div>`
 }
 ${!(S.mq && S.mq.length) ? `<a class="rowlink rvdue" href="#tool-money"><span class="ic">${SV(TI.refund, 2.2)}</span><span style="flex:1"><b>הכסף שלי על השולחן</b><small>שתי דקות, ורואים מה שווה לבדוק</small></span>${CHEV}</a>` : ''}
 ${due ? `<button class="rowlink rvdue" data-review="1"><span class="ic">${SV(TI.review, 2.2)}</span><span style="flex:1"><b>חזרה חכמה</b><small>${due === 1 ? 'שאלה אחת מחכה' : due + ' שאלות מחכות'} לחזרה היום</small></span>${CHEV}</button>` : ''}
 ${askHTML()}
 ${
   recs.length
     ? `<div class="sech"><h2>${S.age ? 'מומלץ לגיל ' + S.age : 'מומלץ בשבילך'}</h2><a href="#learn">הכול</a></div>
 <div class="hscroll">${recs
   .map((t) => {
     const T = TOPICS[t],
       c = T.cat;
     return `<button class="rc" style="--c:${c.c}" data-href="topic-${t}"><span class="ic">${SV(CATI[c.id])}</span><b>${T.name}</b><span>${T.lessons.length} ${T.lessons.length > 1 ? 'שיעורים' : 'שיעור'} · ${T.lessons.reduce((a, l) => a + l.min, 0)} דק'</span></button>`;
   })
   .join('')}</div>`
     : ''
 }
 <section class="news" aria-labelledby="newsH"><div class="nh"><span class="badge">חדש</span><h2 id="newsH">מה השתנה ב-2026</h2></div>
  ${newsRow('minWage')}
  <div class="kv"><span>מדרגת המס של ${Math.round(RATES.tax.v[2][1] * 100)}% חלה עד<small>${RATES.tax.eff}</small></span><b>כ-${nf0(RATES.tax.v[2][0])} ₪</b></div>
  ${newsRow('pensionExempt')}
  ${newsRow('prime')}
  <a class="srcs" href="#privacy">כל המספרים והמקורות שלהם</a>
 </section>
 <p class="disc">מידע כללי לצורכי לימוד, נכון לדצמבר 2026. זה לא ייעוץ פיננסי, פנסיוני או משפטי.</p>`;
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
