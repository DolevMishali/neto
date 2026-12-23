// Ask Neto: AI chat (only inside Claude).
/* --- chat --- */
IC.chat =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 10h.01M12 10h.01M16 10h.01" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const askBtn = (k) =>
  `<button class="askc" data-askctx="${k}" aria-label="שאלו את נטו על ההסבר הזה">${IC.chat}<span>שאלו על זה</span></button>`;
const plain = (h) => {
  const d = document.createElement('div');
  d.innerHTML = h;
  return d.textContent.replace(/\s+/g, ' ').trim();
};
let CTX = null;
const SYS = `אתה "נטו", עוזר לאוריינות פיננסית בישראל, בעיקר לצעירים. ענה בשפה פשוטה וחמה, בלי ז'רגון. ענה בשפה שבה כתובה השאלה, ואם היא לא ברורה, בעברית.
מבנה התשובה: שורה ראשונה היא "שורה תחתונה" של משפט אחד בתוך **כוכביות**. אחריה עד 4 נקודות קצרות שמתחילות ב"- ", או 2–3 משפטים. בלי כותרות.
נתונים ל-2026 שאפשר להסתמך עליהם: שכר מינימום 6,443.85 ₪ לחודש או 35.40 ₪ לשעה (מ-1.4.2026). נקודת זיכוי 242 ₪ לחודש. פנסיה: 6% עובד, 6.5% מעסיק, 6% פיצויים; כברירת מחדל על שכר הבסיס בלי שעות נוספות, עד השכר הממוצע 13,769 ₪. קרן השתלמות: 2.5% עובד, 7.5% מעסיק, תקרת שכר 15,712 ₪, נזילה אחרי 6 שנים. גמל להשקעה: תקרה 83,641 ₪ בשנה, 25% מס על רווח ריאלי במשיכה הונית. משכנתא: מימון עד 75% דירה יחידה, 70% חליפית, 50% להשקעה; החזר עד 50% מההכנסה הפנויה; עד 30 שנה. דמי הבראה במגזר הפרטי 451.50 ₪ ליום. החזר נסיעות עד 22.60 ₪ ליום. מס רכישה דירה יחידה: פטור עד 1,978,745 ₪, אחר כך 3.5% ואז 5%. ערבות בשכירות: עד הנמוך מבין 3 חודשי שכירות לשליש מתקופת השכירות. עוסק פטור עד מחזור 122,833 ₪. דמי אבטלה: 12 חודשי עבודה מתוך 18; מתפטר בלי סיבה מוצדקת ממתין 90 יום. גיל פרישה: 67 לגברים, 62–65 לנשים לפי שנת לידה; קצבת אזרח ותיק בסיסית ליחיד 1,838 ₪; תוספת דחייה של 5% לכל שנה עד גיל 70.
כללים: אם אינך בטוח במספר או בכלל, אמור זאת והפנה לכל זכות (kolzchut.org.il) או לגוף הרשמי. אל תמציא סעיפי חוק או מספרים. אל תיתן המלצת השקעה אישית ואל תמליץ על קופה, בנק או חברה מסוימים; הסבר אפשרויות ושיקולים. בשאלה משפטית מורכבת, המלץ לפנות לעורך דין או לקו לעובד. ענה רק על כסף, עבודה, דיור, מסים וזכויות; על נושא אחר אמור בנימוס שאתה עונה רק על אלה.`;
// today's date (in Israel), so the answer knows which figures and deadlines are still current
const sysNow = () =>
  SYS +
  '\n' +
  `התאריך היום: ${day(ilToday())} (שנה-חודש-יום). הנתונים למעלה נכונים לדצמבר 2026. אם התאריך מאוחר מזה או שהשאלה על שנה אחרת, אמור שהמספרים אולי השתנו והפנה למקור הרשמי.`;
const CH = [];
let chatAbort = null,
  AIS = null;
const chatEl = $('chat'),
  chatLog = $('chatLog'),
  chatIn = $('chatIn');
(async () => {
  try {
    AIS = await window.claude?.use?.('sample');
  } catch (_) {
    AIS = null;
  }
  document.documentElement.classList.toggle('ai', !!AIS);
})();
function fmt(t) {
  const h = esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  return h
    .split('\n')
    .map((l) => l.replace(/^\s*[-•]\s+/, '• '))
    .join('<br>');
}
function bubble(role, html) {
  const d = document.createElement('div');
  d.className = 'msg ' + role;
  d.innerHTML = html;
  chatLog.appendChild(d);
  d.scrollIntoView({ block: 'end' });
  return d;
}
function openChat(q, ctx) {
  if (ctx || (CTX && !ctx)) {
    CH.length = 0;
    chatLog.innerHTML = '';
  }
  CTX = ctx || null;
  chatEl.hidden = false;
  document.body.style.overflow = 'hidden';
  $('chatBack').textContent = CTX ? '→ חזרה לשיעור' : '→ חזרה';
  if (!CH.length) {
    const st = CTX
      ? ['תן לי עוד דוגמה', 'תסביר יותר פשוט', 'איך זה נוגע אליי?', 'מה הטעות הנפוצה כאן?']
      : [
          'ממה מפרישים לפנסיה?',
          'כמה הון עצמי צריך לדירה?',
          'מה ההבדל בין קרן השתלמות לגמל להשקעה?',
          'מגיע לי החזר מס?',
        ];
    chatLog.innerHTML =
      (CTX
        ? `<div class="msg bot ctxm"><small>שואלים על</small><b>${esc(CTX.title)}</b><br>מה לא ברור? אפשר לבקש דוגמה נוספת, הסבר פשוט יותר, או לשאול איך זה נוגע אליך.</div>`
        : `<div class="msg bot"><b>היי, אני נטו.</b><br>שאלו כל שאלה על עבודה, כסף, דיור או זכויות. אני עונה בקצרה, ומפנה למקור כשצריך.</div>`) +
      `<div class="starters">${st.map((x) => `<button class="chip2" data-ask="${x}">${x}</button>`).join('')}</div>`;
  }
  if (q) askAI(q);
  else chatIn.focus();
}
function closeChat() {
  if (chatAbort) chatAbort.abort();
  chatEl.hidden = true;
  document.body.style.overflow = $('lesson').hidden ? '' : 'hidden';
  if (CTX && !$('lesson').hidden) {
    const f = document.querySelector('#stepBox [data-askctx],#fb [data-askctx]');
    if (f) f.focus();
  }
}
async function askAI(q) {
  q = q.trim();
  if (!q) return;
  const st = chatLog.querySelector('.starters');
  if (st) st.remove();
  if (!AIS) {
    bubble('bot', "הצ'אט זמין כשפותחים את נטו בתוך Claude.");
    return;
  }
  CH.push({ role: 'user', content: q });
  bubble('me', esc(q));
  const b = bubble('bot', '<span class="typing">חושב…</span>');
  $('chatSend').disabled = true;
  chatAbort = new AbortController();
  try {
    const pre =
      sysNow() +
      (CTX
        ? '\n\nהמשתמש נמצא באמצע שיעור באפליקציה וקורא את ההסבר הבא:\n"""' +
          CTX.text +
          '"""\nענה בהקשר של ההסבר הזה, ואם צריך הוסף דוגמה קצרה עם מספרים. אם השאלה רחבה יותר, ענה עליה כרגיל.'
        : '');
    const msgs = CH.map((m, i) => ({
      role: m.role,
      content: i === 0 ? pre + '\n\nהשאלה: ' + m.content : m.content,
    }));
    const r = await AIS(msgs, {
      onText: ({ text }) => {
        b.innerHTML = fmt(text);
        b.scrollIntoView({ block: 'end' });
      },
      signal: chatAbort.signal,
      cache: false,
    });
    b.innerHTML = fmt(r.text) + '<small class="aid">תשובה של מודל AI. בדקו מספרים חשובים במקור.</small>';
    CH.push({ role: 'assistant', content: r.text });
  } catch (e) {
    CH.pop();
    if (e && e.code === 'not_granted') {
      b.textContent = "אין הרשאה להשתמש בצ'אט כאן.";
      AIS = null;
      document.documentElement.classList.remove('ai');
    } else if (e && e.code === 'rate_limited') b.textContent = 'יותר מדי שאלות ברגע. נסו שוב בעוד דקה.';
    else if (e && e.name === 'AbortError') b.remove();
    else b.textContent = 'משהו השתבש. נסו שוב.';
  } finally {
    $('chatSend').disabled = false;
    chatAbort = null;
    chatIn.focus();
  }
}
$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = chatIn.value;
  chatIn.value = '';
  askAI(q);
});
$('chatBack').addEventListener('click', closeChat);
chatEl.addEventListener('click', (e) => {
  const s = e.target.closest('[data-ask]');
  if (s) askAI(s.dataset.ask);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !chatEl.hidden) closeChat();
});
app.addEventListener('submit', (e) => {
  if (e.target.id !== 'askForm') return;
  e.preventDefault();
  const i = $('askIn'),
    q = i.value;
  i.value = '';
  openChat(q);
});
function askHTML() {
  return `<form class="ask" id="askForm"><label for="askIn">שורה תחתונה, מה השאלה שלך?</label><div class="askrow"><input id="askIn" enterkeyhint="send" autocomplete="off" placeholder="למשל: ממה מפרישים לפנסיה?"><button aria-label="שליחת שאלה">${IC.send}</button></div></form>`;
}

// a lesson opens once every earlier lesson of its topic that fits the user's age is done:
// a lesson meant for another age does not hold back the ones after it
const isOpen = (l) =>
  TOPICS[l.topic].lessons.slice(0, l.i).every((p) => S.done[p.id] != null || !fitsAge(p, S.age));
const topicDone = (t) => TOPICS[t].lessons.filter((l) => S.done[l.id] != null).length;
function header() {
  document.documentElement.classList.toggle('big', S.big);
  applyTheme();
}
