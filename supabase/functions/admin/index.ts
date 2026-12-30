// Edge function "admin": connects handler.js to this project's keys. Supabase provides the keys by itself;
// the only value to set by hand is SITE_ORIGINS (the site's address, more than one separated by commas).
// deno.json: get packages from npm. Next to a package.json, here or in a folder above, Deno looks only in node_modules,
// and the function does not start (BOOT_ERROR).
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { makeHandler } from './handler.js';

const env = (k: string) => Deno.env.get(k) ?? '';
// new projects have JSON lists of keys; older ones have one key under the old name
const key = (list: string, old: string) => (env(list) ? JSON.parse(env(list))['default'] : '') || env(old);

const url = env('SUPABASE_URL');
const publishable = key('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const secret = key('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

Deno.serve(
  makeHandler({
    caller: (token: string) =>
      createClient(url, publishable, { auth, global: { headers: { Authorization: `Bearer ${token}` } } }),
    auth: createClient(url, secret, { auth }).auth.admin,
    origins: env('SITE_ORIGINS').split(',').map((s) => s.trim()).filter(Boolean),
  }),
);
