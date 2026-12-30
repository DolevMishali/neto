// Tool: guided tax-refund tracker, one card per open tax year (rules in lib/rguide.js).
// State in S.rg[year] = {e employers, c coordinated, f has all 106s, r reasons, g collected docs, s status}.
const rgState = () => (S.rg = S.rg && typeof S.rg === 'object' && !Array.isArray(S.rg) ? S.rg : {});
const RG_EMP = ['לא עבדתי', 'מעסיק אחד', 'שני מעסיקים', 'שלושה ומעלה'];
let rgOpen = null; // the year whose card is open

function rguidePage() {
  const W = refundWindow(ilToday()),
    st = rgState();
  if (!W.years.includes(rgOpen))
    rgOpen = W.soon ? W.oldest : (W.years.find((y) => rgYear(st[y]).s < 2) ?? W.years[0]);
  app.innerHTML = `${backBtn('tool-refund', 'החזר מס')}<div class="ph" style="padding-top:8px"><div><h1>מעקב החזר מס לפי שנה</h1><p>לכל שנה פתוחה: מה לאסוף, מה כבר הגשתם ומתי לבדוק</p></div></div>
 <div class="priv"><i>${IC.lock}</i><p>${accSaves() ? 'נשמר בחשבון שלך, ולא מוצג במסך הניהול.' : '<b>הכול נשאר במכשיר.</b> מה שמסמנים כאן נשמר רק בדפדפן שלך.'}</p></div>
 <p class="mqsum" id="rgSum" aria-live="polite"></p>
 ${W.years.map((y) => rgCard(y, W)).join('')}
 <section class="tbox"><h2>איך מגישים</h2><ol class="steps"><li>נכנסים לאזור האישי באתר רשות המסים.</li><li>בוחרים בקשה להחזר מס לשכירים, ושנה אחת בכל פעם.</li><li>מעלים את המסמכים שאספתם לאותה שנה.</li><li>אחרי ההגשה בודקים מדי פעם את מצב הבקשה באזור האישי.</li></ol>
 <p class="hint">ההגשה בחינם. אפשר להיעזר ביועץ, אבל לא חייבים.</p></section>
 <a class="rowlink" href="#topic-tax"><span>שיעור: מס הכנסה בשפה פשוטה</span>${CHEV}</a>
 ${srcLine('refundYears')}
 <p class="disc">כלי מעקב לצורכי לימוד. אין בו חישוב של סכום ההחזר, והזכאות בפועל נקבעת ברשות המסים.</p>`;
  rgSum();
}

function rgSum() {
  const el = $('rgSum');
  if (!el) return;
  const W = refundWindow(ilToday()),
    n = W.years.filter((y) => rgYear(rgState()[y]).s >= 2).length;
  el.innerHTML = n
    ? `<b>${n === 1 ? 'הוגשה שנה אחת' : `הוגשו ${n} שנים`}</b> מתוך ${W.years.length} שאפשר לבקש עליהן`
    : `אפשר לבקש החזר על ${W.years.length} שנים. פתחו שנה כדי להתחיל.`;
}

function rgCard(y, W) {
  const p = rgPlan(rgState()[y]),
    closing = W.soon && y === W.oldest,
    reasons = RG_REASONS.filter(([k]) => k !== 'reserve' || +y >= 2026),
    btn = (cls, attr, on, t, role = 'radio') =>
      `<button class="${cls}" role="${role}" aria-checked="${on}" ${attr}>${t}</button>`;
  return `<details class="tbox rgy${closing ? ' exp' : ''}" data-rgy="${y}"${y === rgOpen ? ' open' : ''}>
 <summary><b>${y}</b>${closing ? `<span class="rgx">נסגרת ב-${W.lastDay}</span>` : ''}<span class="rgst s${p.s}">${RG_STATUS[p.s]}</span></summary>
 ${closing ? flag('warn', `<b>${rfDaysTxt(W.daysLeft)}</b> לבקש החזר על ${y}. אחרי ה-${W.lastDay} כבר אי אפשר.`) : ''}
 <h3 id="rge${y}">כמה מעסיקים היו לך בשנה הזאת?</h3>
 <div class="ichips" role="radiogroup" aria-labelledby="rge${y}">${RG_EMP.map((t, i) => btn('ichip', `data-rge="${y}:${i}"`, p.e === i, t)).join('')}</div>
 ${p.noWork ? `<p class="hint">אם לא עבדת כשכיר/ה בשנה הזאת, כנראה לא נוכה ממך מס מהשכר, ואין החזר על שכר לבדוק.</p>` : ''}
 ${p.e >= 2 ? btn('tgl', `data-rgt="${y}:c"`, p.c, '<span>היה תיאום מס בין המעסיקים</span><span class="sw" aria-hidden="true"></span>', 'switch') : ''}
 ${p.e != null && !p.noWork ? btn('tgl', `data-rgt="${y}:f"`, p.f, '<span>יש לי טופס 106 מכל מעסיק</span><span class="sw" aria-hidden="true"></span>', 'switch') : ''}
 ${p.need106 ? `<p class="hint">טופס 106 מבקשים ממחלקת השכר של כל מעסיק.</p>` : ''}
 ${
   p.noWork
     ? ''
     : `<h3 id="rgr${y}">מה היה בשנה הזאת?</h3>
 <div class="ichips" role="group" aria-labelledby="rgr${y}">${reasons.map(([k, t]) => `<button class="ichip" aria-pressed="${p.r.includes(k)}" data-rgr="${y}:${k}">${t}</button>`).join('')}</div>
 <h3>מה לאסוף</h3><ul class="rgdocs">${p.docs.map((d) => `<li>${btn('rgdoc', `data-rgg="${y}:${d.k}"`, d.got, d.t, 'checkbox')}</li>`).join('')}</ul>
 <p class="lbl">${p.got === p.docs.length ? 'כל המסמכים נאספו' : `נאספו ${p.got} מתוך ${p.docs.length} מסמכים`}</p>
 ${p.debt ? flag('warn', '<b>ייתכן שיתברר חוב ולא החזר.</b> בשנה עם כמה מעסיקים בלי תיאום מס, כדאי לבדוק קודם בסימולטור באתר רשות המסים.') : ''}
 <a class="rowlink" href="${KZ('החזר מס הכנסה לשכירים')}" target="_blank" rel="noopener"><span>כל זכות: איך מבקשים החזר מס</span>${CHEV}</a>`
 }
 <h3 id="rgs${y}">איפה זה עומד</h3>
 <div class="ichips" role="radiogroup" aria-labelledby="rgs${y}">${RG_STATUS.map((t, i) => btn('ichip', `data-rgs="${y}:${i}"`, p.s === i, t)).join('')}</div>
 ${p.s === 2 ? `<button class="rowlink rfcal" data-rgcal="${y}"><span>תזכורת לבדוק את הבקשה בעוד חודש</span>${CHEV}</button>` : ''}
</details>`;
}

// re-render one year's card in place and keep focus on the control that was used
function rgRedraw(y, el) {
  const card = app.querySelector(`[data-rgy="${y}"]`);
  if (!card) return;
  rgOpen = y;
  card.outerHTML = rgCard(y, refundWindow(ilToday()));
  rgSum();
  focusBack(el);
}

app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rge],[data-rgt],[data-rgr],[data-rgg],[data-rgs]');
  if (b) {
    const [k, v] = Object.entries(b.dataset).find(([n]) => n.startsWith('rg'));
    const [ys, x] = v.split(':'),
      y = +ys,
      st = rgState(),
      cur = rgYear(st[y]);
    if (k === 'rge') cur.e = +x;
    else if (k === 'rgt') cur[x] = !cur[x];
    else if (k === 'rgr') cur.r = cur.r.includes(x) ? cur.r.filter((r) => r !== x) : [...cur.r, x];
    else if (k === 'rgg') cur.g = { ...cur.g, [x]: cur.g[x] ? 0 : 1 };
    else cur.s = +x;
    st[y] = cur;
    save();
    rgRedraw(y, b);
    return;
  }
  const c = e.target.closest('[data-rgcal]');
  if (c) {
    const y = +c.dataset.rgcal,
      d = new Date();
    d.setDate(d.getDate() + 30);
    calSheet(
      {
        uid: 'neto-refund-status-' + y,
        title: `החזר מס על ${y}: לבדוק את מצב הבקשה`,
        desc: `לבדוק באזור האישי באתר רשות המסים מה מצב הבקשה להחזר מס על ${y}, ואם חסר מסמך.`,
        url: KZ('החזר מס הכנסה לשכירים'),
        date: d,
      },
      `neto-refund-status-${y}.ics`,
    );
  }
});
// remember which card is open, so a re-render keeps it
app.addEventListener(
  'toggle',
  (e) => {
    const d = e.target.closest && e.target.closest('[data-rgy]');
    if (d && d.open) rgOpen = +d.dataset.rgy;
  },
  true,
);
