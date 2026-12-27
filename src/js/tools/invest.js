// Tool: an educational comparison of ways to save, by time frame (not a personal pick or ranking).
/* --- invest calculator --- */
const IV = { lump: '20000', month: '500', h: 3, early: 0, st: 0 };
/** @type {any[][]} */
const H = [
  ['עד שנה', 1],
  ['1 עד 3 שנים', 3],
  ['3 עד 6 שנים', 5],
  ['6 שנים ומעלה', 10],
];
const ST = ['שכיר עם קרן השתלמות', 'שכיר בלי קרן השתלמות', 'עצמאי', 'סטודנט או בלי הכנסה קבועה'];
function seg(name, arr, val) {
  return `<div class="segc" role="radiogroup" aria-label="${name}">${arr.map((a, i) => `<button role="radio" aria-checked="${i === val}" data-iv="${name}" data-v="${i}">${Array.isArray(a) ? a[0] : a}</button>`).join('')}</div>`;
}
function investPage() {
  app.innerHTML = `${backBtn('cat-save', 'חיסכון והשקעות')}
  <div class="band" style="--c:var(--save)"><h1>במה לחסוך?</h1><p>השוואה לימודית: אילו סוגי חיסכון קיימים לטווח זמן כזה, ובמה הם שונים.</p></div>
  <p class="disc top" role="note">כלי לימודי שמשווה בין סוגי מוצרים לפי טווח זמן. הוא לא ממליץ על מוצר או על מסלול, והוא לא ייעוץ השקעות או ייעוץ פנסיוני, שבישראל דורשים רישיון ובחינה של המצב האישי.</p>
  <section class="tbox"><div class="fgrid">
    <label class="fld"><span>סכום חד-פעמי (₪)</span><input inputmode="numeric" data-ivn="lump" value="${esc(IV.lump)}"></label>
    <label class="fld"><span>הפקדה חודשית (₪)</span><input inputmode="numeric" data-ivn="month" value="${esc(IV.month)}"></label></div>
    <h2 class="qh">לכמה זמן?</h2>${seg('h', H, IV.h)}
    <h2 class="qh">ייתכן שתצטרך את הכסף לפני הזמן?</h2>${seg('early', ['לא', 'כן, ייתכן'], IV.early)}
    <h2 class="qh">המצב שלך</h2>${seg('st', ST, IV.st)}
  </section><section id="ivRes"></section>`;
  ivResults();
}
function ivRecs() {
  const { h, early, st } = IV,
    lump = num(IV.lump) || 0,
    mo = num(IV.month) || 0,
    R = [];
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
    R.push([
      'גמל להשקעה',
      'נזילה בכל זמן, ואפשר להחליף מסלול בלי לשלם מס באותו רגע. מסלול סולידי חשוף פחות לירידות בטווח קצר.',
      'gemel',
    ]);
  } else {
    if (st === 0 && !early)
      R.push([
        'קרן השתלמות דרך העבודה',
        'המעסיק מוסיף על כל שקל של העובד, והרווחים פטורים ממס עד התקרה. הכסף נעול בדרך כלל 6 שנים.',
        'study',
      ]);
    if (st === 2 && !early && h === 3)
      R.push([
        'קרן השתלמות לעצמאים',
        `הפקדה של עד ${nf0(RATES.studySelfCap.v)} ₪ בשנה פטורה ממס רווחי הון, וחלק ממנה מוכר כהוצאה. הכסף נעול 6 שנים.`,
        'study',
      ]);
    R.push([
      'גמל להשקעה',
      `נזילה בכל זמן, אפשר להחליף מסלול בלי מס באותו רגע, ומשיכה כקצבה מגיל 60 פטורה ממס רווחי הון. יש מסלולים ברמות סיכון שונות, מסולידי ועד מנייתי. תקרת הפקדה: ${nf0(RATES.gemelCap.v)} ₪ בשנה.`,
      'gemel',
    ]);
    if (h === 3)
      R.push([
        'תיק השקעות או קרן מחקה מדד',
        'גמיש לגמרי וללא תקרה. משלמים {{R:capitalGainsTax}} מס על הרווח הריאלי כשמוכרים, ולכן מעבר בין השקעות עולה במס.',
        null,
      ]);
    if (early)
      R.push([
        'כסף שאולי יידרש מוקדם',
        'נהוג להחזיק אותו בנפרד מהחיסכון לטווח ארוך, במקום נזיל כמו קרן כספית.',
        'kaspit',
      ]);
  }
  const notes = [];
  if (lump > RATES.gemelCap.v && h >= 2)
    notes.push(
      'הסכום החד-פעמי גבוה מתקרת ההפקדה השנתית לגמל להשקעה. את היתרה אפשר לפזר על פני כמה שנים או להשקיע בדרך אחרת.',
    );
  if (st === 3 && h >= 2)
    notes.push('נהוג להחזיק קרן חירום נזילה של כמה חודשי הוצאות לפני חיסכון לטווח ארוך.');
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
  box.innerHTML = fillRates(`<div class="tbox"><h2>סוגי חיסכון שנהוג להשוות לטווח כזה</h2>
   <ul class="recs">${R.map(([t, w, k]) => `<li><span class="dot" aria-hidden="true"></span><div><b>${t}</b><p>${w}</p>${k ? `<a href="#topic-${k}">לשיעור על זה ${FW}</a>` : ''}</div></li>`).join('')}</ul>
   <p class="note-s">הסדר ברשימה לא מדרג את המוצרים. כל אחד מתאים לאנשים שונים, לפי המצב האישי.</p>
   ${notes.map((n) => `<p class="hint">${n}</p>`).join('')}</div>
  <div class="tbox"><h2>כמה זה יכול להיות בעוד ${years === 1 ? 'שנה' : years + ' שנים'}</h2>
   <div class="fig" id="ivFig" role="img" aria-label="גרף צמיחה בשלושה תרחישים"></div>
   <ul class="legend"><li><i style="background:var(--mute)"></i>הפקדת<b>${nf0(dep)} ₪</b><span></span></li>${sc.map(([r, n, c]) => `<li><i style="background:${c}"></i>${n}<b>${nf0(fv(lump, mo, r, years))} ₪</b><span></span></li>`).join('')}</ul>
   <p class="note-s">הציר התחתון: שנים מהיום. אפשר להזיז את האצבע על הגרף. תרחישי תשואה שנתית אחרי דמי ניהול, להמחשה בלבד. זו לא תחזית ולא המלצה. השקעות יכולות גם לרדת.</p></div>
  ${srcLine('studySelfCap', 'gemelCap')}`);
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
