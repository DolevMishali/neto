// A stand-in for a Supabase project, for the browser checks (tests/e2e_accounts.py): the real migrations and admin
// function, with a small copy of the sign-in API. Local only; prints its port. Usage: node tests/db/server.mjs
// POST /test/<what> lets a check act from outside: reset, user, active, signout, state, put, min, mail.
import { createServer } from 'node:http';
import { createHmac, randomUUID } from 'node:crypto';
import { DOMAIN, PASS, makeHandler } from '../../supabase/functions/admin/handler.js';
import { database } from './supabase.mjs';

const d = await database();
const passwords = new Map();
const refresh = new Map(); // refresh token -> claims
let factors = [];
let admin;
const MIN = (await d.one('select min_v from private.client')).min_v;
let mail = null; // the last password recovery message: {email, link}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const claimsOf = (token) => {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  } catch {
    return null;
  }
};
const userOf = async (id) => {
  const u = await d.one('select id, email from auth.users where id = $1', [id]);
  return u && { ...u, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, factors: factors.filter((f) => f.user === id) };
};
const grant = async (id, session, aal = 'aal1') => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const claims = { sub: id, session_id: session, aal, role: 'authenticated', aud: 'authenticated', exp, iat: exp - 3600 };
  const refresh_token = randomUUID();
  refresh.set(refresh_token, claims);
  const access_token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}.${b64('test')}`;
  return { access_token, refresh_token, token_type: 'bearer', expires_in: 3600, expires_at: exp, user: await userOf(id) };
};
const who = (req) => {
  const c = claimsOf((req.headers.authorization || '').slice(7));
  return c && { id: c.sub, session: c.session_id, aal: c.aal };
};
const rpc = (caller, fn, args) => {
  if (!/^\w+$/.test(fn) || !Object.keys(args).every((k) => /^\w+$/.test(k))) throw new Error('bad call');
  const list = Object.keys(args).map((n, i) => `${n} => $${i + 1}`).join(', ');
  return d.as(caller, `select public.${fn}(${list}) as r`, Object.values(args)).then((r) => r[0].r);
};
const result = (p) => p.then((data) => ({ data, error: null }), (error) => ({ data: null, error }));

const authAdmin = {
  createUser: ({ email, password }) => result((async () => {
    if (await d.one('select 1 from auth.users where email = $1', [email])) throw { code: 'email_exists' };
    const id = await d.newLogin(email);
    passwords.set(id, password);
    return { user: { id, email } };
  })()),
  getUserById: (id) => result(userOf(id).then((user) => {
    if (!user) throw { code: 'user_not_found' };
    return { user };
  })),
  updateUserById: (id, v) => result(Promise.resolve(passwords.set(id, v.password)).then(() => ({}))),
  deleteUser: (id) => result(d.db.query('delete from auth.users where id = $1', [id])),
};
const origins = [];
const adminFn = makeHandler({
  caller: (token) => {
    const c = claimsOf(token);
    return { rpc: (fn, args) => result(rpc(c && { id: c.sub, session: c.session_id, aal: c.aal }, fn, args)) };
  },
  auth: authAdmin,
  origins,
});

// the code an authenticator app shows now for the secret ABCDEFGH (RFC 6238)
function codeNow() {
  const at = Buffer.alloc(8);
  at.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac('sha1', Buffer.from('00443214c7', 'hex')).update(at).digest(),
    i = h[19] & 15;
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1000000).padStart(6, '0');
}
async function reset() {
  await test.min({ v: MIN });
  await d.db.exec(`update public.profiles set role = 'user'; delete from auth.users; delete from public.audit_log;
    delete from public.user_features; update public.features set on_default = (key <> 'class');`);
  if (process.env.NO_ADMIN) return; // like a new project: tests/e2e_smoke.py --admin makes its own
  const id = await d.newLogin('admin@example.com');
  passwords.set(id, 'admin-password');
  factors = [];
  mail = null;
  await d.db.query('select private.make_admin($1, $2)', ['admin@example.com', 'Admin']);
  admin = await d.signIn(id, 'aal2');
}
const test = {
  reset,
  async user({ username, password, name = username, minor = false }) {
    const id = await d.newLogin(username + DOMAIN);
    passwords.set(id, PASS + password);
    await d.call(admin, 'admin_add_profile', id, name, minor, minor ? 'Parent' : null, minor ? '2027-01-01' : null);
    return { id };
  },
  active: ({ id, on }) => d.call(admin, 'admin_set_active', id, on),
  feature: ({ id, key, on }) => d.call(admin, 'admin_set_feature', id, key, on),
  signout: ({ id }) => d.call(admin, 'admin_sign_out', id),
  sessions: async ({ id }) => d.one('select count(*)::int as n from auth.sessions where user_id = $1', [id]),
  state: ({ id }) => d.one('select data, rev from public.user_state where user_id = $1', [id]),
  // the oldest version of the app that may save, as a migration would set it
  min: ({ v }) => d.db.query('update private.client set min_v = $1', [v]).then(() => null),
  // what another device of this user saved
  put: ({ id, data }) => d.db.query('update public.user_state set data = $2, rev = rev + 1 where user_id = $1', [id, data]).then(() => null),
  mail: () => mail,
};
await reset();

// what tests/e2e_smoke.py does with the secret key, and what it tries without the app; just enough to try the smoke test itself
const SECRET = 'sb_secret_local_stand_in';
async function direct(req, path, query, body) {
  const secret = req.headers.apikey === SECRET;
  if (path === '/auth/v1/admin/users' && secret) {
    const { data, error } = await authAdmin.createUser(body);
    return error ? [422, error] : [200, data.user];
  }
  if (path.startsWith('/auth/v1/admin/users/') && secret) return (await authAdmin.deleteUser(path.split('/').pop())).error ? [500, {}] : [200, {}];
  const table = path.match(/^\/rest\/v1\/(\w+)$/)?.[1];
  if (!table) return null;
  const cols = Object.keys(body),
    at = query.get('user_id')?.slice(3);
  if (![...cols, table].every((k) => /^\w+$/.test(k))) return [400, {}];
  const sql = {
    GET: `select ${query.get('select')?.replace(/[^\w,]/g, '')} from public.${table}`,
    DELETE: `delete from public.${table} where user_id = $1`,
    PATCH: `update public.${table} set ${cols.map((c, i) => `${c} = $${i + 2}`)} where user_id = $1`,
    POST: `insert into public.${table} (${cols}) values (${cols.map((_, i) => '$' + (i + 1))})`,
  }[req.method];
  const values = [...(req.method === 'PATCH' || req.method === 'DELETE' ? [at] : []), ...Object.values(body)];
  try {
    const rows = secret ? (await d.db.query(sql, values)).rows : await d.as(who(req), sql, values);
    return [req.method === 'POST' ? 201 : 200, rows];
  } catch (e) {
    return [e.code === '42501' ? 403 : 400, { code: e.code, message: e.message }];
  }
}
async function api(req, path, query, body) {
  const me = who(req);
  const here = await direct(req, path, query, body);
  if (here) return here;
  if (path.startsWith('/test/')) return [200, (await test[path.slice(6)](body)) ?? {}];
  if (path === '/auth/v1/token' && query.get('grant_type') === 'password') {
    const u = await d.one('select id from auth.users where email = $1', [body.email]);
    if (!u || passwords.get(u.id) !== body.password) return [400, { code: 'invalid_credentials', message: 'Invalid login credentials' }];
    await d.db.query('update auth.users set last_sign_in_at = now() where id = $1', [u.id]);
    return [200, await grant(u.id, (await d.signIn(u.id)).session)];
  }
  if (path === '/auth/v1/token') {
    const c = refresh.get(body.refresh_token);
    const live = c && (await d.one('select 1 from auth.sessions where id = $1', [c.session_id]));
    return live ? [200, await grant(c.sub, c.session_id, c.aal)] : [400, { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }];
  }
  if (path === '/auth/v1/signup') return [422, { code: 'signup_disabled', message: 'Signups not allowed for this instance' }];
  if (path === '/auth/v1/recover') {
    // the same answer whether the account exists or not, as Supabase does
    const u = await d.one('select id from auth.users where email = $1', [body.email]);
    if (u) {
      const s = await grant(u.id, (await d.signIn(u.id)).session);
      const hash = new URLSearchParams({ access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in, expires_at: s.expires_at, token_type: 'bearer', type: 'recovery' });
      mail = { email: body.email, link: `${query.get('redirect_to')}#${hash}` };
    }
    return [200, {}];
  }
  if (path.startsWith('/auth/v1/') && !me) return [401, { code: 'no_authorization', message: 'no token' }];
  if (path === '/auth/v1/logout') {
    const others = query.get('scope') === 'others';
    await d.db.query(`delete from auth.sessions where user_id = $1 and (id = $2) <> $3`, [me.id, me.session, others]);
    return [204, null];
  }
  if (path === '/auth/v1/user') {
    if (req.method === 'PUT' && body.password) passwords.set(me.id, body.password);
    return [200, await userOf(me.id)];
  }
  // the second factor: enrol, challenge, verify; the right code is 123456, or the real one of the secret
  if (path === '/auth/v1/factors') {
    const f = { id: randomUUID(), user: me.id, factor_type: 'totp', status: 'unverified', friendly_name: body.friendly_name };
    factors.push(f);
    return [200, { id: f.id, type: 'totp', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M1 1h7v7H1z"/></svg>', secret: 'ABCDEFGH', uri: 'otpauth://x' } }];
  }
  const step = path.match(/^\/auth\/v1\/factors\/([\w-]+)(?:\/(\w+))?$/);
  if (step) {
    const f = factors.find((x) => x.id === step[1] && x.user === me.id);
    if (req.method === 'DELETE') factors = factors.filter((x) => x !== f);
    if (step[2] !== 'verify') return [200, { id: f.id, type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 }];
    if (!['123456', codeNow()].includes(body.code)) return [422, { code: 'mfa_verification_failed', message: 'Invalid TOTP code entered' }];
    f.status = 'verified';
    return [200, await grant(me.id, me.session, 'aal2')];
  }
  if (path.startsWith('/rest/v1/rpc/')) {
    try {
      return [200, await rpc(me, path.slice(13), body)];
    } catch (e) {
      return [e.code === '42501' ? 403 : 400, { code: e.code, message: e.message }];
    }
  }
  return [404, { message: 'not here: ' + path }];
}
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString();
  const cors = { 'access-control-allow-origin': req.headers.origin || '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, x-supabase-api-version, prefer, content-profile, accept-profile, x-retry-count', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE' };
  if (url.pathname === '/functions/v1/admin') {
    if (req.headers.origin && !origins.includes(req.headers.origin)) origins.push(req.headers.origin);
    const r = await adminFn(new Request(url, { method: req.method, headers: req.headers, ...(raw && { body: raw }) }));
    res.writeHead(r.status, { ...cors, 'content-type': 'application/json' });
    return res.end(await r.text());
  }
  if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
  try {
    const [status, body] = await api(req, url.pathname, url.searchParams, raw ? JSON.parse(raw) : {});
    res.writeHead(status, { ...cors, 'content-type': 'application/json' });
    res.end(status === 204 ? undefined : JSON.stringify(body ?? null));
  } catch (e) {
    console.error(e);
    res.writeHead(500, cors).end('{}');
  }
});
server.listen(Number(process.env.PORT) || 0, '127.0.0.1', () => console.log(server.address().port));
