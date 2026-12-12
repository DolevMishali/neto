// Unit tests for the scam-message check (src/js/lib/scam.js): known patterns vs ordinary messages.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';

const { scamCheck } = loadApp(['lib/scam.js'], ['scamCheck']);
const has = (r, ...ids) => ids.every((x) => r.signs.includes(x));

describe('scamCheck: phishing-like messages are flagged', () => {
  it('fake tax refund with a non-government link', () => {
    const r = scamCheck(
      'רשות המסים: איתרנו עבורך החזר מס של 2,340 ₪. לקבלה היכנסו: http://taxes-refund-il.com/a',
    );
    assert.equal(r.level, 'bad');
    assert.ok(has(r, 'gov', 'lure', 'link'), r.signs.join());
    assert.deepEqual([...r.links], ['taxes-refund-il.com']);
  });
  it('parcel fee with a short link', () => {
    const r = scamCheck('דואר ישראל: החבילה שלך ממתינה, יש להסדיר דמי משלוח 5.90 ₪ bit.ly/3xYz');
    assert.ok(has(r, 'short', 'pay', 'gov'), r.signs.join());
  });
  it('account blocked, enter your card details', () => {
    const r = scamCheck('חשבונך ייחסם תוך 24 שעות. לאימות הזינו את פרטי הכרטיס: www.secure-bank-login.net');
    assert.ok(has(r, 'urgent', 'personal', 'link'), r.signs.join());
  });
  it('dormant pension money to withdraw now', () => {
    const r = scamCheck('שלום, אותרו לך כספי פנסיה רדומים! ניתן למשוך אותם עכשיו, השאירו פרטים');
    assert.ok(has(r, 'pension', 'lure'), r.signs.join());
    assert.equal(r.level, 'bad');
  });
  it('English: suspended account, verify your password', () => {
    const r = scamCheck('Your account is suspended. Verify your password at http://appleid-check.co');
    assert.ok(has(r, 'urgent', 'personal', 'link'), r.signs.join());
  });
});

describe('scamCheck: ordinary messages are not flagged as bad', () => {
  for (const m of [
    'היי, נפגשים מחר בשמונה?',
    'קוד האימות שלך לכניסה הוא 482913. אין למסור אותו לאף אחד.',
    'תזכורת: התור שלך לרופא נקבע ליום שלישי בשעה 10:00',
    'המשכורת לחודש נובמבר הועברה לחשבונך. היה לנו שבוע אחרון עמוס!',
    'הזמנתך התקבלה. לפרטים: www.shufersal.co.il',
  ])
    it(m.slice(0, 30), () => assert.notEqual(scamCheck(m).level, 'bad', scamCheck(m).signs.join()));
  it('a link alone is a caution, not a warning', () => {
    assert.equal(scamCheck('הזמנתך התקבלה. לפרטים: www.shufersal.co.il').level, 'link');
    assert.equal(scamCheck('').level, 'none');
  });
});
