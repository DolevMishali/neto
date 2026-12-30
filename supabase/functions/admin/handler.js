// The admin steps that need Supabase's secret key: making a sign-in, setting a password and deleting.
// Everything else the admin page does is a database function (see supabase/migrations).
//
// Who is asking is decided by the database, with the caller's own token (admin_check: the one admin, a live
// session, a second factor). The secret key is used only after that.
//
// `caller(token)` → { rpc(name, args) } with the caller's rights; `auth` = supabase.auth.admin with the secret key.
// Both answer { data, error }, so tests can stand in for them.

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
// Users sign in with a name, and Supabase wants an email: the name gets an ending that no mailbox can have.
// Supabase also wants at least 6 characters, so a short beta password is stored with a fixed beginning.
// The app does the same when signing in (src/js/account/client.js); a test keeps the two equal.
export const DOMAIN = '@neto.invalid';
export const PASS = 'neto:';
const NAME = /^[a-z0-9][a-z0-9._-]{1,29}$/;
const MAX_BODY = 4096;

class Refuse extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

const text = (v, max) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s || s.length > max) throw new Refuse(400, 'bad_input');
  return s;
};
const emailOf = (v) => {
  const s = text(v, 30).toLowerCase();
  if (!NAME.test(s)) throw new Refuse(400, 'bad_username');
  return s + DOMAIN;
};
const passwordOf = (v) => {
  if (typeof v !== 'string' || v.length < 5 || v.length > 60) throw new Refuse(400, 'bad_password');
  return PASS + v;
};
const must = ({ data, error }) => {
  if (!error) return data;
  if (error.code === 'email_exists') throw new Refuse(409, 'username_taken');
  if (error.code === 'user_not_found') throw new Refuse(404, 'no_user');
  throw error;
};
export function makeHandler({ caller, auth, origins }) {
  const actions = {
    async create(db, b) {
      const email = emailOf(b.username);
      const password = passwordOf(b.password);
      const name = text(b.name, 80);
      const minor = b.minor === true;
      const guardian = minor && b.guardian ? text(b.guardian, 80) : null;
      const version = guardian ? text(b.consentVersion, 20) : null;
      const { user } = must(await auth.createUser({ email, email_confirm: true, password }));
      const { error } = await db.rpc('admin_add_profile', {
        p_user: user.id,
        p_name: name,
        p_minor: minor,
        p_guardian: guardian,
        p_consent_version: version,
      });
      if (error) {
        must(await auth.deleteUser(user.id)); // no half-made accounts
        throw error;
      }
      return { id: user.id };
    },

    // every open session ends too, so a lost phone or a password that got around stops working now
    async password(db, b, target) {
      const password = passwordOf(b.password);
      must(await db.rpc('admin_note', { p_action: 'password', p_user: target.id }));
      must(await auth.updateUserById(target.id, { password }));
      must(await db.rpc('admin_sign_out', { p_user: target.id }));
      return {};
    },

    async delete(db, b, target) {
      if (emailOf(b.username) !== target.email) throw new Refuse(400, 'name_mismatch');
      must(await db.rpc('admin_note', { p_action: 'delete', p_user: target.id }));
      must(await auth.deleteUser(target.id));
      return {};
    },
  };

  return async function handle(req) {
    const origin = req.headers.get('origin');
    const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'origin' };
    if (origin && origins.includes(origin)) {
      headers['access-control-allow-origin'] = origin;
      headers['access-control-allow-headers'] = 'authorization, apikey, content-type, x-client-info';
      headers['access-control-allow-methods'] = 'POST';
    }
    const answer = (status, body) => new Response(body && JSON.stringify(body), { status, headers });
    if (req.method === 'OPTIONS') return answer(204, null);
    try {
      if (req.method !== 'POST') throw new Refuse(405, 'method');
      if (origin && !origins.includes(origin)) throw new Refuse(403, 'origin');
      const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      if (!token) throw new Refuse(401, 'sign_in');
      const db = caller(token);
      const check = await db.rpc('admin_check', {});
      if (check.error || check.data !== true) throw new Refuse(403, 'not_allowed');

      const raw = await req.text();
      if (raw.length > MAX_BODY) throw new Refuse(413, 'too_big');
      let b = null;
      try {
        b = JSON.parse(raw);
      } catch (_) {}
      if (!b || typeof b !== 'object' || !Object.hasOwn(actions, b.action)) throw new Refuse(400, 'bad_input');

      let target = null;
      if (b.action !== 'create') {
        if (!UUID.test(b.id)) throw new Refuse(400, 'bad_input');
        target = must(await auth.getUserById(b.id)).user;
        // the admin's own account is looked after in the Supabase dashboard, so a slip here can't lock them out
        if (target.id === must(await db.rpc('load_me', {})).id) throw new Refuse(400, 'own_account');
      }
      return answer(200, { ok: true, ...(await actions[b.action](db, b, target)) });
    } catch (e) {
      if (e instanceof Refuse) return answer(e.status, { error: e.message });
      // only the code: a message could name the user
      console.error('admin function failed', (e && (e.code || e.name)) || 'unknown');
      return answer(500, { error: 'failed' });
    }
  };
}
