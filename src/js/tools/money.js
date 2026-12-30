// Tool: "my money on the table": a short yes/no checklist -> what is worth checking, by when, and how.
// The rules live in lib/money.js. Answers (S.mq) and "handled" marks (S.mt) stay on the device.
const mqState = () => (S.mq = Array.isArray(S.mq) ? S.mq.filter((k) => MQ.some((q) => q[0] === k)) : []);
const mtState = () => (S.mt = S.mt && typeof S.mt === 'object' && !Array.isArray(S.mt) ? S.mt : {});
const MTOOL = { refund: 'מגיע לי החזר מס?', slip: 'בדיקת התלוש שלי' };

let mqI = null; // the question on screen; MQ.length = all answered (shows the list of answers)
function moneyPage() {
  if (mqI == null) mqI = mqState().length ? MQ.length : 0;
  app.innerHTML = `${backBtn('tools', 'כלים')}<div class="ph" style="padding-top:8px"><div><h1>הכסף שלי על השולחן</h1><p>עונים על כמה שאלות, ורואים מה שווה לבדוק, עד מתי ואיך</p></div></div>
 <p class="privs">${IC.lock}<span>${accSaves() ? 'נשמר בחשבון שלך, ולא מוצג במסך הניהול.' : 'התשובות נשמרות רק במכשיר ולא נשלחות לשום מקום'}</span></p>
 <div id="mqAsk"></div>
 <div class="mqsum" id="mqSum" aria-live="polite"></div>
 <div id="mqRes"></div>`;
  mqAsk();
  mqRes();
}

// one yes/no question at a time; after the last one, the answers as switches that can be changed
function mqAsk() {
  const el = $('mqAsk');
  if (!el) return;
  const a = mqState();
  if (mqI < MQ.length) {
    const [k, q] = MQ[mqI];
    el.innerHTML = `<section class="mqq qcard" aria-labelledby="mqQ"><div class="qh"><span>שאלה ${mqI + 1} מתוך ${MQ.length}</span><span class="num" aria-hidden="true">${pad2(mqI + 1)}</span></div>
 <p id="mqQ" tabindex="-1">${q}</p>
 <div class="yn"><button class="yes" data-mqa="1"${a.includes(k) ? ' aria-describedby="mqWas"' : ''}>כן</button><button data-mqa="0">לא</button></div>
 ${a.includes(k) ? '<p class="hint" id="mqWas">בפעם הקודמת ענית כן.</p>' : ''}
 <div class="qf">${mqI ? '<button class="linkbtn" data-mqback="1">לשאלה הקודמת</button>' : '<span></span>'}<button class="linkbtn" data-mqall="1">לראות את כל השאלות</button></div></section>`;
    return;
  }
  el.innerHTML = `<section class="mqq"><h2 class="lbl">התשובות שלך</h2>
 ${MQ.map(([k, q]) => `<button class="tgl" role="switch" aria-checked="${a.includes(k)}" data-mq="${k}"><span>${q}</span><span class="sw" aria-hidden="true"></span></button>`).join('')}
 <button class="linkbtn" data-mqre="1">לענות מחדש, שאלה אחרי שאלה</button></section>`;
}

function mqRes() {
  const el = $('mqRes');
  if (!el) return;
  const ops = moneyOpps(mqState(), ilToday()),
    mt = mtState();
  $('mqSum').innerHTML = ops.length
    ? `<b>${ops.length === 1 ? 'דבר אחד ששווה לבדוק' : `${ops.length} דברים ששווה לבדוק`}</b><span class="num" aria-hidden="true">${ops.length}</span>`
    : mqI < MQ.length
      ? 'עונים על השאלות, והרשימה תופיע כאן.'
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

const mqGo = (i) => {
  mqI = i;
  mqAsk();
  mqRes();
  const f = $('mqQ') || app.querySelector('.mqq [data-mq]');
  if (f) f.focus({ preventScroll: true });
};
app.addEventListener('click', (e) => {
  const ans = e.target.closest('[data-mqa]');
  if (ans) {
    const k = MQ[mqI][0],
      a = mqState().filter((x) => x !== k);
    S.mq = ans.dataset.mqa === '1' ? [...a, k] : a;
    save();
    mqGo(mqI + 1);
    return;
  }
  if (e.target.closest('[data-mqback]')) return mqGo(Math.max(0, mqI - 1));
  if (e.target.closest('[data-mqre]')) return mqGo(0);
  if (e.target.closest('[data-mqall]')) return mqGo(MQ.length);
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
