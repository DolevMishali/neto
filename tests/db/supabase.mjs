// A Postgres in memory (PGlite) that looks to our migrations like a Supabase project: the roles, auth.users,
// auth.sessions, auth.uid(), auth.jwt() and the wide default rights that Supabase gives on the public schema.
// It is a stand-in: sign-in itself, and Supabase's own rights on auth.sessions, are checked on the test project.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = new URL('../../supabase/migrations/', import.meta.url);
export const migrations = (dir = DIR) => readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
grant usage on schema auth, public to anon, authenticated, service_role;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, last_sign_in_at timestamptz);
create table auth.sessions (id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade, created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant execute on all functions in schema auth to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;`;

// dir, files: the migrations to start with, all of this version by default
export async function database(dir = DIR, files = migrations(dir)) {
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of files) await db.exec(readFileSync(new URL(f, dir), 'utf8'));

  // Run one statement the way the API does: as a role, with the claims of a token.
  const as = (who, sql, params = []) =>
    db.transaction(async (tx) => {
      const claims = who ? { sub: who.id, session_id: who.session, aal: who.aal || 'aal1', role: 'authenticated' } : {};
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
      await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}`);
      return (await tx.query(sql, params)).rows;
    });
  const call = async (who, fn, ...args) => {
    const marks = args.map((_, i) => '$' + (i + 1)).join(',');
    return (await as(who, `select public.${fn}(${marks}) as r`, args))[0].r;
  };
  // a save as the app sends it: with the number of its version
  const save = (who, data, rev, client = 1) => call(who, 'save_state', data, rev, client);
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];
  const signIn = async (id, aal = 'aal1') => ({
    id,
    aal,
    session: (await one('insert into auth.sessions (user_id) values ($1) returning id', [id])).id,
  });
  const newLogin = async (email) => (await one('insert into auth.users (email) values ($1) returning id', [email])).id;
  return { db, as, call, save, one, signIn, newLogin };
}
