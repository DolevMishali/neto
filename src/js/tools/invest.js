// Tool: what suits me to save/invest.
/* --- invest calculator --- */
const IV = { lump: '20000', month: '500', h: 3, early: 0, risk: 1, st: 0 };
const H = [
  ['עד שנה', 1],
  ['1 עד 3 שנים', 3],
  ['3 עד 6 שנים', 5],
  ['6 שנים ומעלה', 10],
];
const RISK = ['לא נוח לי', 'קצת זה בסדר', 'בסדר גמור'];
const ST = ['שכיר עם קרן השתלמות', 'שכיר בלי קרן השתלמות', 'עצמאי', 'סטודנט או בלי הכנסה קבועה'];
function seg(name, arr, val) {
  return `<div class="segc" role="radiogroup" aria-label="${name}">${arr.map((a, i) => `<button role="radio" aria-checked="${i === val}" data-iv="${name}" data-v="${i}">${Array.isArray(a) ? a[0] : a}</button>`).join('')}</div>`;
}
function investPage() {
  app.innerHTML = `${backBtn('cat-save', 'חיסכון והשקעות')}
  <div class="band" style="--c:var(--save)"><h1>מה מתאים לי?</h1><p>כמה כסף, לכמה זמן, ומה המוצרים שמתאימים בדרך כלל למצב כזה.</p></div>
  <section class="tbox"><div class="fgrid">
    <label class="fld"><span>סכום חד-פעמי (₪)</span><input inputmode="numeric" data-ivn="lump" value="${esc(IV.lump)}"></label>
    <label class="fld"><span>הפקדה חודשית (₪)</span><input inputmode="numeric" data-ivn="month" value="${esc(IV.month)}"></label></div>
    <h2 class="qh">לכמה זמן?</h2>${seg('h', H, IV.h)}
    <h2 class="qh">ייתכן שתצטרך את הכסף לפני הזמן?</h2>${seg('early', ['לא', 'כן, ייתכן'], IV.early)}
    <h2 class="qh">ירידות זמניות בדרך?</h2>${seg('risk', RISK, IV.risk)}
    <h2 class="qh">המצב שלך</h2>${seg('st', ST, IV.st)}
  </section><section id="ivRes"></section>`;
  ivResults();
}
function ivRecs() {
  const { h, early, risk, st } = IV,
    lump = num(IV.lump) || 0,
    mo = num(IV.month) || 0,
    R = [];
  const track =
    h < 2 ? 'סולידי' : risk === 0 ? 'סולידי או אג"ח' : risk === 1 || h === 2 ? 'משולב' : 'מנייתי או מחקה מדד';
  if (h === 0) {
    R.push([
      'קרן כספית',
      'הכסף זמין בתוך יום עסקים בערך, והסיכון נמוך מאוד. מתאים לקרן חירום ולכסף לטווח קצר.',
      'kaspit',
    ]);
    if (!early)
      R.push(['פיקדון בנקאי', 'אם בטוח שלא תצטרך את הכסף לפני הזמן, פיקדון נותן ריבית ידועה מראש.', null]);
  } else if (h === 1) {
    R.push([
      'קרן כספית או פיקדון',
      'לטווח של עד שלוש שנים חשוב שהכסף לא ייפגע מירידה בדיוק כשתצטרך אותו.',
      'kaspit',
    ]);
    R.push(['גמל להשקעה במסלול סולידי', 'נזילה בכל זמן, ואפשר להחליף מסלול בלי לשלם מס באותו רגע.', 'gemel']);
  } else {
    if (st === 0 && !early)
      R.push([
        'קודם כול: קרן ההשתלמות שלך',
        'המעסיק מוסיף על כל שקל שלך, והרווחים פטורים ממס עד התקרה. ודאו שאתם מנצלים אותה, ושהמסלול מתאים לכם.',
        'study',
      ]);
    if (st === 2 && !early && h === 3)
      R.push([
        'קרן השתלמות לעצמאים',
        `הפקדה של עד ${nf0(RATES.studySelfCap.v)} ₪ בשנה פטורה ממס רווחי הון, וחלק ממנה מוכר כהוצאה. הכסף נעול 6 שנים.`,
        'study',
      ]);
    R.push([
      `גמל להשקעה, מסלול ${track}`,
      `נזילה בכל זמן, אפשר להחליף מסלול בלי מס באותו רגע, ומשיכה כקצבה מגיל 60 פטורה ממס רווחי הון. תקרת הפקדה: ${nf0(RATES.gemelCap.v)} ₪ בשנה.`,
      'gemel',
    ]);
    if (h === 3)
      R.push([
        'תיק השקעות או קרן מחקה מדד',
        'גמיש לגמרי וללא תקרה. משלמים 25% מס על הרווח הריאלי כשמוכרים, ולכן מעבר בין השקעות עולה במס.',
        null,
      ]);
    if (early)
      R.push(['חלק בקרן כספית', 'את מה שאולי תצטרך מוקדם שימו בצד, בנפרד מהחיסכון לטווח ארוך.', 'kaspit']);
  }
  const notes = [];
  if (lump > RATES.gemelCap.v && h >= 2)
    notes.push(
      'הסכום החד-פעמי גבוה מתקרת ההפקדה השנתית לגמל להשקעה. את היתרה אפשר לפזר על פני כמה שנים או להשקיע בדרך אחרת.',
    );
  if (st === 3 && h >= 2)
    notes.push('לפני השקעה לטווח ארוך, כדאי שתהיה לך קרן חירום נזילה של כמה חודשי הוצאות.');
  return { R, notes, lump, mo, years: H[h][1] };
}
function ivResults() {
  const box = $('ivRes');
  if (!box) return;
  const { R, notes, lump, mo, years } = ivRecs(),
    oldFig = $('ivFig');
  const dep = lump + mo * 12 * years,
    sc = [
      [0.02, 'תרחיש זהיר (2%)', 'var(--home)'],
      [0.04, 'תרחיש בינוני (4%)', 'var(--save)'],
      [0.06, 'תרחיש אופטימי (6%)', '#c58f00'],
    ];
  box.innerHTML = `<div class="tbox"><h2>מה בדרך כלל מתאים למצב כזה</h2>
   <ol class="recs">${R.map(([t, w, k], i) => `<li><span class="num">${i + 1}</span><div><b>${t}</b><p>${w}</p>${k ? `<a href="#topic-${k}">לשיעור על זה ${FW}</a>` : ''}</div></li>`).join('')}</ol>
   ${notes.map((n) => `<p class="hint">${n}</p>`).join('')}</div>
  <div class="tbox"><h2>כמה זה יכול להיות בעוד ${years === 1 ? 'שנה' : years + ' שנים'}</h2>
   <div class="fig" id="ivFig" role="img" aria-label="גרף צמיחה בשלושה תרחישים"></div>
   <ul class="legend"><li><i style="background:var(--mute)"></i>הפקדת<b>${nf0(dep)} ₪</b><span></span></li>${sc.map(([r, n, c]) => `<li><i style="background:${c}"></i>${n}<b>${nf0(fv(lump, mo, r, years))} ₪</b><span></span></li>`).join('')}</ul>
   <p class="note-s">הציר התחתון: שנים מהיום. אפשר להזיז את האצבע על הגרף. תרחישי תשואה שנתית אחרי דמי ניהול, להמחשה בלבד. זו לא תחזית ולא המלצה. השקעות יכולות גם לרדת.</p></div>
  ${srcLine('studySelfCap', 'gemelCap')}
  <p class="disc">זה כלי לימודי שמציג התאמה כללית בין טווח לסוגי מוצרים. הוא לא ייעוץ השקעות, שבישראל דורש רישיון ובחינה של המצב האישי שלך.</p>`;
  if (oldFig) $('ivFig').replaceWith(oldFig); // keep the same chart element so a change animates instead of redrawing from scratch
  const ys = [...Array(years + 1).keys()];
  lineChart($('ivFig'), {
    series: [
      { name: 'הפקדות', color: 'var(--mute)', vals: ys.map((y) => lump + mo * 12 * y), dash: 1 },
      ...sc.map(([r, n, c]) => ({ name: n, color: c, vals: ys.map((y) => fv(lump, mo, r, y)) })),
    ],
    xl: (y) => (y ? String(y) : 'היום'),
    tt: (y) => (y ? 'שנה ' + y : 'היום'),
    fmt: (v) => nf0(v) + ' ₪',
  });
}
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-iv]');
  if (!b) return;
  IV[b.dataset.iv] = +b.dataset.v;
  b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', x === b));
  ivResults();
});
let ivT = null;
app.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.ivn;
  if (!k) return;
  IV[k] = e.target.value;
  clearTimeout(ivT);
  ivT = setTimeout(ivResults, 250);
});
