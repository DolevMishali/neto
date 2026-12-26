// Tool: payslip check, reading numbers from an uploaded PDF.
/* pdf */
// pdf.js 3.11.174 is served with the app's own files (public/vendor/pdfjs/, Apache-2.0), not from
// an outside server, so reading a payslip asks no one else for anything
const PDFJS = 'vendor/pdfjs/';
// a payslip PDF is usually well under 1 MB; refuse anything far bigger before reading it
const SLIP_MAX_MB = 10;
const loadScript = (src) =>
  new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = () => no(new Error('load'));
    document.head.appendChild(s);
  });
async function pdfLib() {
  if (!window.pdfjsLib) {
    await loadScript(PDFJS + 'pdf.worker.min.js');
    await loadScript(PDFJS + 'pdf.min.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
  }
  return window.pdfjsLib;
}
/** @type {any[][]} */
const LABELS = [
  ['pen', /(פנסיה|תגמולים|גמל|קצבה).{0,20}(עובד|עמית)|(עובד|עמית).{0,20}(פנסיה|תגמולים|גמל)/],
  ['hish', /השתלמות.{0,20}(עובד|עמית)|(עובד|עמית).{0,20}השתלמות/],
  ['base', /שכר\s*(יסוד|בסיס)|משכורת\s*(בסיס|יסוד|חודשית)/],
  ['ot', /שעות\s*נוספות|ש"נ/],
  ['travel', /נסיעות|נסיעה/],
  ['gross', /ברוטו|סה"?כ\s*תשלומים/],
  ['tax', /מס\s*הכנסה/],
  ['bl', /ביטוח\s*לאומי/],
  ['health', /(מס|ביטוח|דמי)\s*בריאות/],
  ['net', /נטו/],
  ['points', /נק(ודות|')?\s*זיכוי/],
];
async function slipPdf(buf, pw) {
  const lib = await pdfLib();
  const doc = await lib.getDocument({ data: buf, password: pw || undefined }).promise;
  const pages = doc.numPages;
  const page = await doc.getPage(1);
  const box = $('slipPrev');
  const vp0 = page.getViewport({ scale: 1 }),
    sc = Math.min(2, ((box.clientWidth || 340) * 2) / vp0.width),
    vp = page.getViewport({ scale: sc });
  const cv = document.createElement('canvas');
  cv.width = vp.width;
  cv.height = vp.height;
  await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
  const tc = await page.getTextContent();
  const lines = [];
  tc.items.forEach((it) => {
    if (!it.str.trim()) return;
    const y = it.transform[5],
      x = it.transform[4];
    let l = lines.find((l) => Math.abs(l.y - y) < 3);
    if (!l) {
      l = { y, items: [] };
      lines.push(l);
    }
    l.items.push({ x, s: it.str.trim() });
  });
  const found = {};
  for (const l of lines) {
    l.items.sort((a, b) => b.x - a.x);
    const t = l.items.map((i) => i.s).join(' '),
      rt = [...t].reverse().join('');
    const nums = l.items
      .map((i) => ({ x: i.x, n: /^-?[\d,]+(\.\d+)?$/.test(i.s) ? numRaw(i.s) : null }))
      .filter((i) => i.n != null);
    for (const [k, re] of LABELS) {
      if (found[k] != null || !(re.test(t) || re.test(rt))) continue;
      if (k === 'pen' && found.hish == null && /השתלמות/.test(t + rt)) continue;
      let c = nums;
      if (k === 'points') c = nums.filter((i) => i.n > 0 && i.n < 20);
      else c = nums.filter((i) => i.n >= 1);
      if (!c.length) continue;
      c.sort((a, b) => a.x - b.x);
      found[k] = c[0].n;
      break;
    }
  }
  lines.sort((a, b) => b.y - a.y);
  doc.destroy();
  return { cv, found, lines: lines.map((l) => l.items), pages };
}
async function slipFile(file, pw) {
  const msg = $('slipMsg'),
    prev = $('slipPrev'),
    pwBox = $('slipPw');
  pwBox.innerHTML = '';
  const dl = app.querySelector('.drop span');
  if (dl) dl.textContent = file.name;
  if (file.type.startsWith('image/')) {
    const u = URL.createObjectURL(file);
    prev.innerHTML = `<img src="${u}" alt="התלוש שהעלית">`;
    SL.prev = prev.innerHTML;
    SL.msg =
      'הצגנו את התמונה כדי שיהיה קל להעתיק ממנה את המספרים לשדות. שורה לא ברורה? חפשו אותה במילון בתחתית הדף.';
    slipXrSet(null);
    msg.textContent = SL.msg;
    return;
  }
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    msg.textContent = 'אפשר להעלות קובץ PDF או תמונה. אפשר גם להזין את המספרים ידנית.';
    return;
  }
  if (file.size > SLIP_MAX_MB * 1024 * 1024) {
    msg.textContent = `הקובץ גדול מ-${SLIP_MAX_MB} MB, ותלוש רגיל קטן בהרבה. אפשר להזין את המספרים ידנית.`;
    return;
  }
  msg.textContent = 'קוראים את הקובץ…';
  try {
    const { cv, found, lines, pages } = await slipPdf(await file.arrayBuffer(), pw);
    prev.innerHTML = '';
    prev.appendChild(cv);
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'העמוד הראשון של התלוש');
    try {
      SL.prev = `<img src="${cv.toDataURL('image/jpeg', 0.8)}" alt="העמוד הראשון של התלוש">`;
    } catch (_) {
      SL.prev = '';
    }
    const ks = Object.keys(found);
    ks.forEach((k) => {
      SL.v[k] = String(found[k]);
      const i = app.querySelector(`[data-f="${k}"]`);
      if (i) i.value = found[k];
    });
    slipXrSet(lines);
    SL.msg = ks.length
      ? `זיהינו ${ks.length} שדות ומילאנו אותם. בדקו מול התלוש שהם נכונים, ותקנו אם צריך.`
      : 'לא הצלחנו לזהות מספרים בקובץ הזה. אפשר להעתיק אותם מהתלוש לשדות.';
    if (pages > 1) SL.msg += ' בקובץ יש יותר מעמוד אחד, וקראנו רק את הראשון. את שאר העמודים בדקו בעצמכם.';
    msg.textContent = SL.msg;
  } catch (e) {
    if (e && e.name === 'PasswordException') {
      msg.textContent = pw ? 'הסיסמה לא נכונה. נסו שוב.' : 'התלוש מוגן בסיסמה (בדרך כלל מספר תעודת הזהות).';
      pwBox.innerHTML = `<label class="fld"><span>סיסמת הקובץ</span><input type="password" id="slipPwIn" autocomplete="off"></label><p class="note-s">הסיסמה משמשת רק לפתיחת הקובץ במכשיר שלך. היא לא נשלחת ולא נשמרת.</p><button class="sbtn" id="slipPwGo">פתיחה</button>`;
      $('slipPwGo').onclick = () => slipFile(file, $('slipPwIn').value);
      return;
    }
    msg.textContent =
      e && e.message === 'load'
        ? 'לא הצלחנו לטעון את קורא ה-PDF. אפשר להזין את המספרים ידנית.'
        : 'לא הצלחנו לקרוא את הקובץ. אפשר להזין את המספרים ידנית.';
  }
}
app.addEventListener('click', (e) => {
  if (e.target.id === 'slipSample') {
    Object.assign(SL.v, Object.fromEntries(Object.entries(SAMPLE).map(([k, v]) => [k, String(v)])));
    app.querySelectorAll('[data-f]').forEach((i) => (i.value = SL.v[i.dataset.f] ?? ''));
    return;
  }
  if (e.target.id === 'slipGo') {
    slipRead();
    SL.ran = true;
    slipResults();
    const r = $('slipRes');
    if (r) r.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  if (e.target.id === 'slipTour') {
    slipRead();
    const l = mineLesson();
    if (l) {
      TOPICS.mine = { name: 'התלוש שלי', cat: CATS[0], lessons: [l] };
      openLesson(l.id, l);
    }
    return;
  }
  if (e.target.id === 'jqCopy') {
    const t = 'שאלות לפני עבודה חדשה:\n' + JOBQ.map((q, i) => `${i + 1}. ${q[0]}`).join('\n');
    const m = $('jqMsg');
    try {
      navigator.clipboard.writeText(t).then(
        () => (m.textContent = 'הרשימה הועתקה.'),
        () => (m.textContent = 'לא הצלחנו להעתיק. אפשר לסמן את הטקסט ידנית.'),
      );
    } catch (_) {
      m.textContent = 'לא הצלחנו להעתיק.';
    }
  }
});
app.addEventListener('change', (e) => {
  if (e.target.id === 'slipFile' && e.target.files[0]) slipFile(e.target.files[0]);
});
app.addEventListener('input', (e) => {
  const f = e.target.dataset && e.target.dataset.f;
  if (f) SL.v[f] = e.target.value;
});
