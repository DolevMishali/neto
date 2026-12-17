// Tool: payslip check, part 3. The X-ray: every line read from an uploaded PDF, what it is and what
// to check (data: lib/slip-lines.js), and a dictionary to look up a line by its name, for a photo
// or a paper payslip. Rows live in memory (SL.rows) like the rest of the tool.
const slipLessonName = (id) => (ALL.find((l) => l.id === id) || {}).name || '';

function slipLineBody(e) {
  const ln = e.lesson && slipLessonName(e.lesson);
  return `<p class="xrn"><b>${e.name}</b> · <span class="xk k-${e.k}">${slipKind(e.k)}</span></p><p>${e.what}</p>${e.check ? `<p class="xrc">${e.check}</p>` : ''}${ln ? `<button class="linkbtn" data-why="${e.lesson}">לשיעור: ${ln}</button>` : ''}`;
}
const slipKind = (k) => (SLIP_KINDS.find((x) => x[0] === k) || ['', ''])[1];

function slipXrHTML() {
  const rows = SL.rows;
  if (!rows) return '';
  const known = rows.filter((r) => r.e),
    unk = rows.filter((r) => !r.e);
  if (!rows.length)
    return `<section class="tbox" id="slipXr"><h2 id="slipXrH">רנטגן התלוש</h2><p class="hint">לא מצאנו בקובץ שורות עם סכומים. אולי זה קובץ סרוק. אפשר לחפש כל שורה במילון למטה.</p></section>`;
  const row = (r, i) =>
    `<li class="xr"><details><summary><span class="xrl" lang="he" dir="rtl">${esc(r.label)}</span><b class="num" dir="ltr">${nf(r.amount)}</b></summary><div class="xrb">${slipLineBody(r.e)}</div></details></li>`;
  const groups = SLIP_KINDS.map(([k, t]) => [t, known.filter((r) => r.e.k === k)]).filter((g) => g[1].length);
  return `<section class="tbox" id="slipXr"><h2 id="slipXrH">רנטגן התלוש</h2>
  <p class="hint">זיהינו ${known.length} שורות בתלוש. לחצו על שורה כדי לראות מה היא ומה כדאי לבדוק בה.</p>
  ${groups.map(([t, rs]) => `<h3 class="xrg">${t}</h3><ul class="xrs">${rs.map(row).join('')}</ul>`).join('')}
  ${
    unk.length
      ? `<details class="more xru"><summary>שורות שלא זיהינו (${unk.length})</summary><ul class="xrs">${unk
          .map(
            (r) =>
              `<li class="xr xrq"><span class="xrl" lang="he" dir="rtl">${esc(r.label)}</span><b class="num" dir="ltr">${nf(r.amount)}</b><button class="linkbtn" data-xq="${esc(r.label)}">חיפוש במילון</button></li>`,
          )
          .join('')}</ul></details>`
      : ''
  }
  <p class="note-s">הזיהוי אוטומטי וההסברים כלליים. שמות השורות משתנים בין מעסיקים, אז בדקו כל סכום מול התלוש עצמו.</p></section>`;
}

function slipDictHTML() {
  return `<section class="tbox" id="slipDict"><h2 id="slipDictH">מה זו השורה הזאת?</h2>
  <p class="hint">יש בתלוש שורה שלא ברור מה היא? כתבו את השם שלה כמו שהוא מופיע בתלוש.</p>
  <label class="fld"><span>שם השורה בתלוש</span><input id="slipDq" type="search" autocomplete="off" value="${esc(SL.dq || '')}"></label>
  <div id="slipDr" aria-live="polite">${slipDictRes()}</div>
  <details class="more"><summary>כל השורות במילון</summary>${SLIP_KINDS.map(
    ([k, t]) =>
      `<h3 class="xrg">${t}</h3><ul class="xrs">${SLIP_LINES.filter((e) => e.k === k)
        .map(
          (e) =>
            `<li class="xr"><details><summary><span class="xrl">${e.name}</span></summary><div class="xrb">${slipLineBody(e)}</div></details></li>`,
        )
        .join('')}</ul>`,
  ).join('')}</details></section>`;
}

function slipDictRes() {
  const q = (SL.dq || '').trim();
  if (!q) return '';
  const r = slipLineSearch(q, fold);
  if (!r.length) return `<p class="hint">לא מצאנו שורה כזאת במילון. אפשר לשאול את מחלקת השכר מה היא.</p>`;
  return `<ul class="xrs">${r.map((e, i) => `<li class="xr"><details${i ? '' : ' open'}><summary><span class="xrl">${e.name}</span></summary><div class="xrb">${slipLineBody(e)}</div></details></li>`).join('')}</ul>`;
}

// lines from the PDF reader (or the test hook) -> rows, and redraw the X-ray in place
function slipXrSet(lines) {
  SL.rows = lines ? slipXray(lines) : null;
  const old = $('slipXr'),
    html = slipXrHTML();
  if (old) old.outerHTML = html || '<div id="slipXr"></div>';
}

app.addEventListener('input', (e) => {
  if (e.target.id === 'slipDq') {
    SL.dq = e.target.value;
    const r = $('slipDr');
    if (r) r.innerHTML = slipDictRes();
  }
});
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-xq]');
  if (!b) return;
  SL.dq = b.dataset.xq;
  const i = $('slipDq');
  if (i) {
    i.value = SL.dq;
    $('slipDr').innerHTML = slipDictRes();
    i.scrollIntoView({ block: 'center', behavior: 'smooth' });
    i.focus({ preventScroll: true });
  }
});
