// Class mode: teacher accounts. Only a salted hash of each password is kept here, never the password.
/* ===== teacher accounts =====
   Each entry: [user name, salt, hash], made by the account tool at #cls-admin on the owner's device
   (PBKDF2-SHA256, CLS_ITER rounds, 256 bits, base64). To add a teacher, paste the line the tool shows.
   The check runs in the browser, so it keeps people who do not have an account out of the teacher
   screens; it is not a server login. Passwords are long and random, so the hashes can't be guessed back. */
const TEACHERS = [['teacher', 'Q4UhjJXggJG94tpq', 'c1V//2XS6CvvXPp0/wg7rRQjzXZh7oXG6t5JicwLkOU=']];
const CLS_ITER = 150000;
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const clsUser = (u) =>
  String(u || '')
    .trim()
    .toLowerCase();
async function clsHash(user, pass, salt) {
  const enc = new TextEncoder(),
    key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: enc.encode('neto-t1:' + clsUser(user) + ':' + salt),
      iterations: CLS_ITER,
    },
    key,
    256,
  );
  return b64(new Uint8Array(bits));
}
// the line for TEACHERS, for a new account
async function teacherLine(user, pass) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(12)));
  return JSON.stringify([clsUser(user), salt, await clsHash(user, pass, salt)]);
}
// true when the user name and password match an account; extra: accounts to check besides TEACHERS (tests)
async function teacherOk(user, pass, extra) {
  const u = clsUser(user),
    row = [...TEACHERS, ...(extra || [])].find((t) => t[0] === u);
  if (!row || !pass) return false;
  const h = unb64(await clsHash(u, pass, row[1])),
    want = unb64(row[2]);
  let d = h.length ^ want.length;
  for (let i = 0; i < Math.min(h.length, want.length); i++) d |= h[i] ^ want[i];
  return d === 0;
}
// a random password for a new account: 12 characters, about 60 bits
function clsPassword() {
  const r = crypto.getRandomValues(new Uint8Array(12));
  return [...r].map((x) => 'abcdefghijkmnpqrstuvwxyzACDEFGHJKLMNPQRTUVWXY3479'[x % 49]).join('');
}
