// Tool: "my money on the table": a short yes/no checklist -> what is worth checking, by when, and how.
// The rules live in lib/money.js. Answers (S.mq) and "handled" marks (S.mt) stay on the device.
const mqState = () => (S.mq = Array.isArray(S.mq) ? S.mq.filter((k) => MQ.some((q) => q[0] === k)) : []);
const mtState = () => (S.mt = S.mt && typeof S.mt === 'object' && !Array.isArray(S.mt) ? S.mt : {});
const MTOOL = { refund: 'מגיע לי החזר מס?', slip: 'בדיקת התלוש שלי' };

function moneyPage() {
  const a = mqState();
  app.innerHTML = `${backBtn('tools', 'כלים')}<div class="ph" style="padding-top:8px"><div><h1>הכסף שלי על השולחן</h1><p>מסמנים מה נכון לגביך, ורואים מה שווה לבדוק, עד מתי ואיך</p></div></div>
 <div class="priv"><i>${IC.lock}</i><p><b>הכול נשאר במכשיר.</b> התשובות נשמרות רק בדפדפן שלך ולא נשלחות לשום מקום.</p></div>
 ${MQ.map(([k, q]) => `<button class="tgl" role="switch" aria-checked="${a.includes(k)}" data-mq="${k}"><span>${q}</span><span class="sw" aria-hidden="true"></span></button>`).join('')}
 <p class="mqsum" id="mqSum" aria-live="polite"></p>
 <div id="mqRes"></div>`;
  mqRes();
}

function mqRes() {
  const el = $('mqRes');
  if (!el) return;
  const ops = moneyOpps(mqState(), new Date()),
    mt = mtState();
  $('mqSum').innerHTML = ops.length
    ? `<b>${ops.length === 1 ? 'דבר אחד ששווה לבדוק' : `${ops.length} דברים ששווה לבדוק`}</b>`
    : 'סמנו מה נכון לגביך, והרשימה תופיע כאן.';
  el.innerHTML = ops.length
    ? ops
        .map((o) => {
          const done = !!mt[o.id];
          return `<article class="tbox opp${done ? ' done' : ''}"><h2>${o.title}</h2>
 ${o.soon ? flag('warn', `<b>שנת המס ${o.oldest} נסגרת ב-${o.lastDay}.</b> ${rfDaysTxt(o.daysLeft)} לבקש עליה החזר. אחרי זה הכסף נשאר אצל המדינה.`) : ''}
 <p>${o.why}</p>${o.years ? `<p class="lbl">אפשר לבקש על כל שנה מ-${o.years[0]} עד ${o.years[o.years.length - 1]}</p>` : ''}
 <ol class="steps">${o.how.map((h) => `<li>${h}</li>`).join('')}</ol>
 <a class="rowlink" href="${o.kz}" target="_blank" rel="noopener"><span>כל זכות: ${o.title}</span>${CHEV}</a>
 ${o.tool ? `<a class="rowlink" href="#tool-${o.tool}"><span>${MTOOL[o.tool]}</span>${CHEV}</a>` : ''}
 ${o.topic ? `<a class="rowlink" href="#topic-${o.topic}"><span>שיעור: ${TOPICS[o.topic].name}</span>${CHEV}</a>` : ''}
 <button class="ichip" aria-pressed="${done}" data-mt="${o.id}">${done ? 'טיפלתי בזה ✓' : 'טיפלתי בזה'}</button></article>`;
        })
        .join('') +
      `<p class="disc">בדיקה כללית לפי כללים, בלי סכומים. זה לא ייעוץ: הזכאות בפועל נקבעת מול הגוף הרשמי, לפי הנתונים המלאים שלך.</p>`
    : '';
}

app.addEventListener('click', (e) => {
  const q = e.target.closest('[data-mq]');
  if (q) {
    const k = q.dataset.mq,
      a = mqState();
    S.mq = a.includes(k) ? a.filter((x) => x !== k) : [...a, k];
    q.setAttribute('aria-checked', S.mq.includes(k));
    save();
    mqRes();
    return;
  }
  const m = e.target.closest('[data-mt]');
  if (m) {
    const mt = mtState(),
      k = m.dataset.mt;
    if (mt[k]) delete mt[k];
    else mt[k] = day();
    save();
    mqRes();
    focusBack(m);
  }
});
