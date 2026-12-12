// Calendar reminders for deadlines: an RFC 5545 (.ics) all-day event and a Google Calendar link.
// Pure: no DOM. Unit-tested in tests/unit/ics.test.mjs.
const icsEsc = (s) =>
  String(s)
    .replace(/[\\;,]/g, (c) => '\\' + c)
    .replace(/\n/g, '\\n');
const utf8Len = (ch) => {
  const c = ch.codePointAt(0);
  return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
};
// content lines longer than 75 octets continue on the next line after one space
function icsFold(line) {
  const out = [];
  let cur = '',
    n = 0;
  for (const ch of line) {
    const b = utf8Len(ch);
    if (n + b > 75) {
      out.push(cur);
      cur = ' ';
      n = 1;
    }
    cur += ch;
    n += b;
  }
  out.push(cur);
  return out.join('\r\n');
}
const ymd = (d) =>
  d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
const nextDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
// one all-day event on `date` (a local Date) with a reminder `alarmDays` before it
function icsEvent({ uid, title, desc, url, date, alarmDays = 7 }) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Neto//Deadlines//HE',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}@neto`,
    `DTSTAMP:${ymd(date)}T000000Z`,
    `DTSTART;VALUE=DATE:${ymd(date)}`,
    `DTEND;VALUE=DATE:${ymd(nextDay(date))}`,
    `SUMMARY:${icsEsc(title)}`,
    `DESCRIPTION:${icsEsc(desc)}`,
    ...(url ? [`URL:${url}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEsc(title)}`,
    `TRIGGER:-P${alarmDays}D`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(icsFold).join('\r\n') + '\r\n';
}
// the same all-day event as a Google Calendar "add event" link (works where downloads do not)
const gcalLink = ({ title, desc, date }) =>
  'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' +
  encodeURIComponent(title) +
  '&dates=' +
  ymd(date) +
  '/' +
  ymd(nextDay(date)) +
  '&details=' +
  encodeURIComponent(desc);
