// Class mode: teacher screens (login, account tool, classes, results, projector board) and the demo.
/* ===== class mode: teacher ===== */
const CLS_DEMO = '~demo';
const clsList = () => {
  const c = clsS();
  c.tc = c.tc || {};
  // a unit this version does not have (data from elsewhere) would break the screens
  return (c.tc[c.tu] = (c.tc[c.tu] || []).filter((k) => (k.units = k.units.filter(clsUnit)).length));
};
// the demo: one class with sample results, so a teacher can see the flow before getting an account
function clsDemoSeed() {
  const c = clsS();
  c.tc = c.tc || {};
  if (c.tc[CLS_DEMO] && c.tc[CLS_DEMO].length) return;
  const units = ['money', 'work'],
    id = 0x5a17c3,
    R = (u, d, s) => ({ [u]: { done: d, score: s } });
  c.tc[CLS_DEMO] = [
    {
      name: 'ט׳ 2 (לדוגמה)',
      code: classCode(units, id),
      id,
      units,
      at: day(),
      res: Object.fromEntries([
        ['נועה', { ...R('money', 12, 90), ...R('work', 11, 80) }],
        ['איתי', { ...R('money', 12, 70), ...R('work', 6, null) }],
        ['מאיה', { ...R('money', 9, 60) }],
        ['יוסף', { ...R('money', 12, 100), ...R('work', 11, 90) }],
        ['ליאן', { ...R('money', 4, null) }],
      ]),
    },
  ];
}
function clsLoginPage() {
  const c = clsS(),
    wait = Math.ceil(((c.lock || 0) - Date.now()) / 1000);
  app.innerHTML = `${clsTop()}${backBtn('', 'מצב כיתה')}
 <div class="ph" style="padding-top:8px"><div><h1>כניסת מורים</h1><p>עם שם המשתמש והסיסמה שקיבלת מראש.</p></div></div>
 <form class="tbox" id="clsLogin" novalidate>
  <label class="fld"><span>שם משתמש</span><input id="clsLU" dir="ltr" autocomplete="username" autocapitalize="none" spellcheck="false" aria-describedby="clsLErr"></label>
  <label class="fld"><span>סיסמה</span><input id="clsLP" type="password" dir="ltr" autocomplete="current-password" aria-describedby="clsLErr"></label>
  <p class="err" id="clsLErr" role="alert">${wait > 0 ? `יותר מדי ניסיונות. אפשר לנסות שוב בעוד ${wait} שניות.` : ''}</p>
  <button class="big-btn">כניסה</button>
 </form>
 <p class="mut">אין לך חשבון? החשבונות ניתנים מראש על ידי נטו, כדי שלא כל אחד יוכל לפתוח כיתה.</p>
 <div class="lines">${lrow('data-clsdemo="1"', 'M3 5h18v12H3zM8 21h8M12 17v4', '', 'הדגמה למורים', 'כיתה לדוגמה, בלי חשבון')}</div>`;
  // the account tool (#cls-admin) is for Neto staff: reached by its address, not linked from here
}
async function clsLogin() {
  const c = clsS(),
    er = $('clsLErr'),
    u = $('clsLU').value,
    p = $('clsLP').value;
  if ((c.lock || 0) > Date.now()) {
    er.textContent = `יותר מדי ניסיונות. אפשר לנסות שוב בעוד ${Math.ceil((c.lock - Date.now()) / 1000)} שניות.`;
    return;
  }
  if (!clsUser(u) || !p) {
    er.textContent = 'צריך שם משתמש וסיסמה.';
    return;
  }
  er.textContent = 'בודק…';
  let ok = false;
  try {
    ok = await teacherOk(u, p, CLS_EXTRA);
  } catch (e) {
    // no password check in this browser (crypto.subtle is missing): that is not a wrong password
    er.textContent = 'הדפדפן הזה לא מאפשר לבדוק את הסיסמה. נסו דפדפן אחר או מכשיר אחר.';
    return;
  }
  if (!ok) {
    c.fails = (c.fails || 0) + 1;
    if (c.fails >= 5) {
      c.fails = 0;
      c.lock = Date.now() + 60000;
    }
    save(true);
    er.textContent =
      c.lock > Date.now()
        ? 'יותר מדי ניסיונות. אפשר לנסות שוב בעוד 60 שניות.'
        : 'שם המשתמש או הסיסמה לא נכונים.';
    $('clsLP').value = '';
    $('clsLP').focus();
    return;
  }
  c.fails = 0;
  c.lock = 0;
  c.role = 'teacher';
  c.tu = clsUser(u);
  c.demo = false;
  save(true);
  clsHome();
}
// account tool: makes the line for TEACHERS. The password stays with the person who made it.
function clsAdminPage() {
  app.innerHTML = `${clsTop()}${backBtn('cls-login', 'כניסת מורים')}
 <div class="ph" style="padding-top:8px"><div><small>לצוות נטו</small><h1>יצירת חשבון מורה</h1><p>הכלי יוצר שורת חשבון. הסיסמה לא נשמרת בשום מקום ולא נשלחת.</p><p>שורת החשבון נכנסת לקוד של נטו, וכל אחד יכול לראות אותה שם. לכן לא כותבים שם מלא או מייל בשם המשתמש, ומשתמשים בסיסמה שהכלי יצר ולא בסיסמה ממקום אחר.</p></div></div>
 <form class="tbox" id="clsAdmin" novalidate>
  <label class="fld"><span>שם משתמש</span><input id="clsAU" dir="ltr" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="clsAHint clsAErr"><small id="clsAHint">אותיות באנגלית, ספרות, נקודה, מקף או קו תחתון. 3 עד 24 תווים.</small></label>
  <label class="fld"><span>סיסמה</span><input id="clsAP" dir="ltr" autocomplete="new-password" spellcheck="false" value="${clsPassword()}" aria-describedby="clsAErr"></label>
  <button type="button" class="smallbtn" data-clspw="1">סיסמה חזקה אחרת</button>
  <p class="err" id="clsAErr" role="alert"></p>
  <button class="big-btn">יצירת שורת חשבון</button>
 </form>
 <div id="clsAOut" hidden>
  <h2 class="lbl">שורת החשבון</h2>
  <textarea id="clsALine" class="clsline" dir="ltr" readonly rows="3" aria-label="שורת החשבון"></textarea>
  <button class="big-btn ghost" data-clscopy="clsALine">העתקה</button>
  <ol class="clssteps"><li>שומרים את הסיסמה ומוסרים אותה למורה בעצמכם.</li><li>שולחים לנטו את שורת החשבון בלבד, בלי הסיסמה.</li><li>אחרי שהשורה נוספת לנטו, המורה נכנס/ת עם שם המשתמש והסיסמה.</li></ol>
 </div>`;
}
async function clsAdmin() {
  const u = clsUser($('clsAU').value),
    p = $('clsAP').value,
    er = $('clsAErr');
  if (!/^[a-z0-9._-]{3,24}$/.test(u)) {
    er.textContent = 'שם המשתמש לא תקין.';
    $('clsAU').focus();
    return;
  }
  if (p.length < 12) {
    er.textContent = 'הסיסמה צריכה להיות לפחות 12 תווים.';
    $('clsAP').focus();
    return;
  }
  er.textContent = '';
  $('clsALine').value = await teacherLine(u, p);
  $('clsAOut').hidden = false;
  $('clsALine').focus();
}
function clsTeacherHome() {
  const c = clsS(),
    ls = clsList();
  app.innerHTML = `${clsTop()}
 <div class="ph"><div><small>${c.demo ? 'הדגמה' : esc(c.tu)}</small><h1>הכיתות שלי</h1></div></div>
 ${c.demo ? `${flag('warn', 'זו הדגמה עם נתונים לדוגמה. כדי לפתוח כיתה אמיתית צריך חשבון מורה.')}` : ''}
 ${ls.length ? ls.map((k, i) => noteHTML({ tag: 'a', attrs: `href="#cls-c${i}"`, cat: CLS_UNITS.find((u) => u.id === k.units[0]).cat, k1: 'כיתה', k2: clsShow(k.code), title: esc(k.name), sub: k.units.map((u) => clsUnit(u).name).join(' · '), val: Object.keys(k.res).length, unit: 'תלמידים' })).join('') : `<div class="empty"><b>עוד אין כיתות</b><p>פותחים כיתה, בוחרים יחידות ומקבלים קוד לתלמידים.</p></div>`}
 ${c.demo ? '' : '<a class="big-btn" href="#cls-new" style="margin-top:14px">פתיחת כיתה חדשה</a>'}
 <h2 class="lbl">איך זה עובד</h2>
 <ol class="clssteps"><li>פותחים כיתה ובוחרים יחידות.</li><li>מקרינים את קוד הכיתה. התלמידים פותחים את נטו, בוחרים "יש לי קוד כיתה" (או פרופיל, מצב כיתה) ומקלידים את הקוד וכינוי.</li><li>כל תלמיד/ה לומד/ת את השיעורים ועושה מבחן יחידה. בסוף מקבלים קוד תוצאה.</li><li>מקלידים את קוד התוצאה בעמוד הכיתה, והציון נכנס לטבלה.</li></ol>
 <p class="privl">${IC.lock}<span>אין שרת. הכיתות והתוצאות נשמרות רק במכשיר הזה.</span></p>
 <button class="rowlink" data-clslogout="1" style="margin-top:12px"><span>${c.demo ? 'יציאה מההדגמה' : 'התנתקות'}</span></button>`;
}
function clsNewPage() {
  if (S.cls.demo) return clsTeacherHome();
  app.innerHTML = `${clsTop()}${backBtn('', 'הכיתות שלי')}
 <div class="ph" style="padding-top:8px"><div><h1>כיתה חדשה</h1></div></div>
 <form class="tbox" id="clsNew" novalidate>
  <label class="fld"><span>שם הכיתה</span><input id="clsNN" maxlength="30" placeholder="למשל ט׳ 3" aria-describedby="clsNErr"></label>
  <p class="slbl" id="clsNUl">יחידות</p>
  <div class="clsunits" role="group" aria-labelledby="clsNUl">${CLS_UNITS.map((u) => `<button type="button" class="opick" role="checkbox" aria-checked="false" data-clsu="${u.id}"><span class="lt"><b>${u.name}</b><small>${u.ls.length} שיעורים · ${u.sub}</small></span><span class="ck" aria-hidden="true">${SV('M5 12l5 5 9-10', 3)}</span></button>`).join('')}</div>
  <p class="err" id="clsNErr" role="alert"></p>
  <button class="big-btn">פתיחת הכיתה</button>
 </form>`;
}
function clsNew() {
  const n = $('clsNN').value.trim().slice(0, 30),
    us = [...app.querySelectorAll('[data-clsu][aria-checked="true"]')].map((b) => b.dataset.clsu),
    er = $('clsNErr');
  if (!n) {
    er.textContent = 'צריך שם לכיתה.';
    $('clsNN').focus();
    return;
  }
  if (!us.length) {
    er.textContent = 'צריך לבחור לפחות יחידה אחת.';
    return;
  }
  const id = crypto.getRandomValues(new Uint32Array(1))[0] & 0xffffff,
    ls = clsList();
  ls.unshift({ name: n, code: classCode(us, id), id, units: us, at: day(), res: {} });
  save(true);
  location.hash = 'cls-c0';
}
function clsClassPage(i) {
  const k = clsList()[i];
  if (!k) return clsTeacherHome();
  const names = Object.keys(k.res).sort((a, b) => a.localeCompare(b, 'he')),
    passed = names.filter((n) => k.units.every((u) => k.res[n][u] && k.res[n][u].score >= CLS_PASS)).length,
    sc = names.flatMap((n) => k.units.map((u) => k.res[n][u] && k.res[n][u].score).filter((x) => x != null)),
    avg = sc.length ? Math.round(sc.reduce((a, b) => a + b, 0) / sc.length) : null;
  const cell = (r, u) =>
    r
      ? `<span class="${r.score == null ? '' : r.score >= CLS_PASS ? 'okc' : 'noc'}">${r.score == null ? '—' : r.score + '%'}</span><small dir="ltr">${r.done}/${u.ls.length}</small>`
      : '<span class="mut">—</span>';
  app.innerHTML = `${clsTop()}${backBtn('', 'הכיתות שלי')}
 ${noteHTML({ cat: clsUnit(k.units[0]).cat, cls: 'hero', h: 'h1', k1: 'קוד כיתה', k2: '', title: esc(k.name), sub: k.units.map((u) => clsUnit(u).name).join(' · '), extra: `<b class="clscode num" dir="ltr">${clsShow(k.code)}</b>` })}
 <div class="clsact"><a class="big-btn" href="#cls-b${i}">הקרנה לכיתה</a><button class="big-btn ghost" data-clscopy="${clsShow(k.code)}">העתקת הקוד</button></div>
 <div class="stats3"><div><b class="num">${names.length}</b><span>תלמידים</span></div><div><b class="num">${avg == null ? '—' : avg + '%'}</b><span>ממוצע מבחנים</span></div><div><b class="num">${passed}</b><span>עברו הכול</span></div></div>
 <h2 class="lbl">תוצאות</h2>
 ${names.length ? `<div class="clstw"><table class="clst"><thead><tr><th scope="col">כינוי</th>${k.units.map((u) => `<th scope="col">${clsUnit(u).name}</th>`).join('')}</tr></thead><tbody>${names.map((n) => `<tr><th scope="row">${esc(n)}</th>${k.units.map((u) => `<td>${cell(k.res[n][u], clsUnit(u))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="mut">עוד אין תוצאות. כשתלמידים יראו לך קוד תוצאה, מקלידים אותו כאן.</p>'}
 <h2 class="lbl">הוספת קוד תוצאה</h2>
 <form class="tbox" id="clsRes" data-i="${i}" novalidate>
  <label class="fld"><span>כינוי התלמיד/ה</span><input id="clsRN" maxlength="20" autocomplete="off" aria-describedby="clsRErr"></label>
  <label class="fld"><span>קוד התוצאה</span><input id="clsRC" class="codein" dir="ltr" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH" aria-describedby="clsRErr"></label>
  <p class="err" id="clsRErr" role="alert"></p>
  <button class="big-btn">הוספה לטבלה</button>
 </form>
 <details class="clsls clsbulk"><summary><b>הדבקת כמה קודים בבת אחת</b><small>כינוי וקוד בכל שורה</small></summary>
 <form class="tbox" id="clsResB" data-i="${i}" novalidate>
  <label class="fld"><span>שורה לכל תלמיד/ה</span><textarea id="clsRB" rows="5" autocomplete="off" spellcheck="false" placeholder="נועה ABCD-EFGH" aria-describedby="clsRBHint clsRBErr"></textarea><small id="clsRBHint">למשל: נועה ABCD-EFGH. שורות עם טעות נשארות כאן לתיקון.</small></label>
  <p class="err" id="clsRBErr" role="alert"></p>
  <button class="big-btn">הוספת כל הקודים</button>
 </form></details>
 <details class="clsls clsall"><summary><b>השיעורים בכיתה</b><small>${k.units.reduce((a, u) => a + clsUnit(u).ls.length, 0)} שיעורים</small></summary>
 ${k.units
   .map(clsUnit)
   .map(
     (u) =>
       `<details class="clsls"><summary><b>${u.name}</b><small>${u.ls.length} שיעורים</small></summary><div class="lines">${u.ls
         .map(clsLesson)
         .filter(Boolean)
         .map(
           (l) =>
             `<button class="lrow" data-go="${l.id}"><span class="lt"><b>${l.name}</b><small>${TOPICS[l.topic].name} · ${l.min} דק׳</small></span>${CHEV}</button>`,
         )
         .join('')}</div></details>`,
   )
   .join('')}</details>
 ${S.cls.demo ? '' : `<button class="rowlink" data-clsdel="${i}" style="color:var(--bad);margin-top:18px"><span>מחיקת הכיתה</span></button>`}`;
}
// one result code into class k under nickname n: null when added, or the error to show
function clsPutRes(k, n, code) {
  if (!n) return 'צריך כינוי.';
  const r = readResultCode(clsNorm(code), k.id);
  if (!r) return 'הקוד לא נכון. בדקו שוב את 8 התווים.';
  if (r.other || !k.units.includes(r.unit)) return 'הקוד הזה שייך לכיתה אחרת.';
  const row = (k.res[n] = k.res[n] || {}),
    old = row[r.unit];
  row[r.unit] = {
    done: Math.max(r.done, old ? old.done : 0),
    score:
      r.score == null
        ? old
          ? old.score
          : null
        : Math.max(r.score, old && old.score != null ? old.score : 0),
  };
  return null;
}
function clsAddRes(i) {
  const k = clsList()[i],
    n = $('clsRN').value.trim().slice(0, 20),
    er = $('clsRErr'),
    bad = clsPutRes(k, n, $('clsRC').value);
  if (bad) {
    er.textContent = bad;
    $(n ? 'clsRC' : 'clsRN').focus();
    return;
  }
  save(true);
  route();
  toast(`התוצאה של ${n} נוספה`);
}
// pasted lines, "nickname code" or "code nickname" each; lines with a mistake stay in the box
function clsAddResMany(i) {
  const k = clsList()[i],
    box = $('clsRB'),
    er = $('clsRBErr'),
    keep = [],
    msgs = [];
  let added = 0;
  box.value.split(/\r?\n/).forEach((line, j) => {
    const p = clsResLine(line);
    if (!p) return;
    const bad = clsPutRes(k, p.n, p.c);
    if (bad) {
      keep.push(line);
      msgs.push(`שורה ${j + 1}: ${bad}`);
    } else added++;
  });
  if (!added && !msgs.length) {
    er.textContent = 'אין שורות להוספה.';
    box.focus();
    return;
  }
  if (added) save(true);
  if (!msgs.length) {
    route();
    toast(added === 1 ? 'נוספה תוצאה אחת' : `נוספו ${added} תוצאות`);
    return;
  }
  if (added) {
    // redraw now (route() may redraw later, inside a view transition, and wipe the lines kept below)
    clsClassPage(i);
    const d = app.querySelector('.clsbulk');
    if (d) d.open = true;
  }
  $('clsRB').value = keep.join('\n');
  $('clsRBErr').textContent = (added ? `נוספו ${added}. ` : '') + msgs.join(' · ');
  $('clsRB').focus();
}
// projector board: the class code, how to join, and a question for the whole class
function clsBoardPage(i) {
  const k = clsList()[i];
  if (!k) return clsTeacherHome();
  document.body.classList.add('clsboard');
  const qs = k.units
      .flatMap((u) => clsUnit(u).ls)
      .map(clsLesson)
      .filter(Boolean)
      .flatMap((l) => l.steps.filter((s) => s.t === 'q')),
    q = qs.length && mixOpts(qs[Math.floor(Math.random() * qs.length)]);
  app.innerHTML = `${backBtn('cls-c' + i, esc(k.name))}
 <div class="board">
  <small>קוד הכיתה</small>
  <b class="bcode num" dir="ltr">${clsShow(k.code)}</b>
  <p class="bpath">נכנסים לנטו ← יש לי קוד כיתה</p><p class="bpath2">כבר משתמשים בנטו? פרופיל ← מצב כיתה ← אני תלמיד/ה</p>
 </div>
 ${q ? `<div class="bq"><small>שאלה לכיתה</small><h2>${q.q}</h2><ol class="bqo">${q.o.map((o, j) => `<li data-ok="${j === q.a ? 1 : 0}">${o}</li>`).join('')}</ol><div class="clsact"><button class="big-btn" data-clsreveal="1">לחשוף תשובה</button><button class="big-btn ghost" data-clsq="${i}">שאלה אחרת</button></div><div class="bqe" hidden>${q.e}</div></div>` : ''}`;
}

/* --- clicks and forms --- */
app.addEventListener('click', (e) => {
  if (e.target.closest('[data-clsdemo]')) {
    const c = clsS();
    clsDemoSeed();
    c.role = 'teacher';
    c.tu = CLS_DEMO;
    c.demo = true;
    save(true);
    return clsHome();
  }
  if (e.target.closest('[data-clslogout]')) {
    const c = clsS();
    c.role = null;
    c.tu = null;
    c.demo = false;
    save(true);
    return clsHome();
  }
  if (e.target.closest('[data-clspw]')) {
    $('clsAP').value = clsPassword();
    return;
  }
  const cp = e.target.closest('[data-clscopy]');
  if (cp) {
    const el = $(cp.dataset.clscopy),
      v = el ? el.value : cp.dataset.clscopy;
    try {
      navigator.clipboard.writeText(v).then(
        () => toast('הועתק'),
        () => toast('לא הצלחתי להעתיק. אפשר לסמן ולהעתיק ידנית.'),
      );
    } catch (er) {
      toast('לא הצלחתי להעתיק. אפשר לסמן ולהעתיק ידנית.');
    }
    return;
  }
  const u = e.target.closest('[data-clsu]');
  if (u) {
    u.setAttribute('aria-checked', u.getAttribute('aria-checked') === 'true' ? 'false' : 'true');
    return;
  }
  const d = e.target.closest('[data-clsdel]');
  if (d)
    return sheet({
      title: 'למחוק את הכיתה?',
      danger: true,
      ok: 'מחיקה',
      body: '<p>הכיתה והתוצאות שהוקלדו יימחקו מהמכשיר הזה. תלמידים שכבר נכנסו לא יושפעו.</p>',
      onOk: () => {
        clsList().splice(+d.dataset.clsdel, 1);
        save(true);
        clsHome();
      },
    });
  const q = e.target.closest('[data-clsq]');
  if (q) return clsBoardPage(+q.dataset.clsq);
  if (e.target.closest('[data-clsreveal]')) {
    app.querySelectorAll('.bqo li').forEach((li) => li.classList.add(li.dataset.ok === '1' ? 'ok' : 'off'));
    const ex = app.querySelector('.bqe');
    if (ex) ex.hidden = false;
    e.target.closest('[data-clsreveal]').remove();
  }
});
app.addEventListener('submit', (e) => {
  const f = e.target;
  if (!/^cls(Login|Admin|New|Res|ResB)$/.test(f.id)) return;
  e.preventDefault();
  if (f.id === 'clsLogin') clsLogin();
  else if (f.id === 'clsAdmin') clsAdmin();
  else if (f.id === 'clsNew') clsNew();
  else if (f.id === 'clsResB') clsAddResMany(+f.dataset.i);
  else clsAddRes(+f.dataset.i);
});
