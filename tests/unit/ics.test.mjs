// Unit tests for the calendar reminders in src/js/lib/ics.js.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const { icsEvent, gcalLink } = loadApp(['lib/ics.js'], ['icsEvent', 'gcalLink']);
const utf8 = (s) => Buffer.byteLength(s, 'utf8');
const ev = {
  uid: 'refund-2020',
  title: 'החזר מס על 2020: היום האחרון',
  desc: 'אפשר לבקש החזר מס על שנת 2020 עד היום, באזור האישי באתר רשות המסים. בודקים, אוספים טופסי 106, ומגישים; זה בחינם.',
  url: 'https://www.kolzchut.org.il/he/x',
  date: new Date(2026, 11, 31),
};

describe('icsEvent', () => {
  const ics = icsEvent(ev);
  it('is a calendar with one all-day event and a reminder', () => {
    assert.match(ics, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
    assert.match(ics, /\r\nDTSTART;VALUE=DATE:20261231\r\n/);
    assert.match(ics, /\r\nDTEND;VALUE=DATE:20270101\r\n/);
    assert.match(ics, /\r\nUID:refund-2020@neto\r\n/);
    assert.match(ics, /\r\nTRIGGER:-P7D\r\n/);
    assert.ok(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n'));
  });
  it('uses CRLF only and folds lines at 75 octets', () => {
    assert.equal(ics.replace(/\r\n/g, '').includes('\n'), false);
    for (const line of ics.split('\r\n')) assert.ok(utf8(line) <= 75, `line too long: ${line}`);
  });
  it('escapes commas and semicolons, and unfolds back to the original text', () => {
    const line = ics
      .replace(/\r\n /g, '')
      .split('\r\n')
      .find((l) => l.startsWith('DESCRIPTION:'));
    assert.ok(line.includes('\\,') && line.includes('\\;'), line);
    assert.equal(line.slice('DESCRIPTION:'.length).replace(/\\([,;\\])/g, '$1'), ev.desc);
  });
  it('carries no amounts', () => {
    assert.equal(/₪/.test(ics), false);
  });
});

describe('icsEvent escaping', () => {
  it('escapes backslashes too', () => {
    const t = icsEvent({ ...ev, desc: 'a' + String.fromCharCode(92) + 'b' });
    assert.ok(t.includes('DESCRIPTION:a' + String.fromCharCode(92, 92) + 'b'));
  });
});

describe('gcalLink', () => {
  it('is an all-day Google Calendar event on the same date', () => {
    const u = new URL(gcalLink(ev));
    assert.equal(u.searchParams.get('dates'), '20261231/20270101');
    assert.equal(u.searchParams.get('text'), ev.title);
  });
});
