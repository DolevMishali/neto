// Tool: payslip agent UI. Paste payslip text or use the PDF X-ray rows; checks run locally,
// nothing is uploaded or stored. AI integration point: a future server endpoint may enrich
// explanations only with explicit user consent; no API key ever ships in the client.
function slipAgentHTML() {
  const rows = SL.rows;
  const findings = rows && rows.length ? slipAgentCheck(rows) : null;
  return `<section class="tbox" id="slipAgent"><h2>סוכן התלוש</h2>
  <p class="hint">הדביקו את טקסט התלוש או העלו PDF למעלה, והסוכן יבדוק חריגות ויסביר מה לוודא מול המעסיק. הכול נשאר במכשיר שלכם, שום דבר לא נשלח או נשמר.</p>
  <label class="fld"><span>טקסט התלוש</span><textarea id="slipAgentText" rows="6" dir="rtl"></textarea></label>
  <button class="btn" data-agent="run">בדקו את התלוש</button>
  <button class="linkbtn" data-agent="demo">נסו עם תלוש לדוגמה</button>
  <div id="slipAgentRes" aria-live="polite">${findings ? slipAgentRes(findings) : ''}</div>
  <p class="note-s">זה הסבר לימודי כללי, לא ייעוץ פיננסי או מיסויי. לפני החלטה, בדקו מול מחלקת השכר או איש מקצוע.</p></section>`;
}
function slipAgentRes(findings) {
  const icon = { ok: '✓', check: '!', missing: '?' };
  return `<ul class="xrs">${findings.map((f) => `<li class="xr"><b>${icon[f.level]} ${f.title}</b><p>${f.body}</p></li>`).join('')}</ul>`;
}
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-agent]');
  if (!b) return;
  const lines = slipAgentLines(b.dataset.agent === 'demo' ? SLIP_AGENT_DEMO.join('\n') : $('slipAgentText').value);
  if (!lines.length) return;
  slipXrSet(lines);
  $('slipAgentRes').innerHTML = slipAgentRes(slipAgentCheck(SL.rows));
});
