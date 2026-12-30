-- Accounts for the closed pilot: who may use Neto, each user's saved state, progress the admin may see,
-- feature flags and a log of what the admin did.
--
-- Rules that hold here, in the database, whatever the app sends:
--   * a request counts only if the account is active and its session still exists (private.me_ok), so
--     switching an account off or signing it out works at once and not only when the access token runs out
--   * a user reads only their own rows, and writes only through save_state() and accept_terms()
--   * the budget, the answers in tools and class mode stay on the user's device: user_state can't hold them
--   * the admin never gets user_state: only counts from user_progress
--   * admin functions need the admin's own session with a second factor (private.admin_ok)
--   * there is one admin, who can't be switched off or deleted from the app

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

/* ---------- tables ---------- */

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  role text not null default 'user' check (role in ('user', 'admin')),
  active boolean not null default true,
  minor boolean not null default false,
  guardian_name text check (char_length(btrim(guardian_name)) between 1 and 80),
  guardian_consent_at timestamptz,
  guardian_consent_version text,
  terms_version text,
  terms_at timestamptz,
  created_at timestamptz not null default now(),
  constraint admin_is_active check (role <> 'admin' or active),
  constraint consent_is_whole check (num_nonnulls(guardian_name, guardian_consent_at, guardian_consent_version) in (0, 3)),
  constraint minor_needs_consent check (not (minor and active) or guardian_consent_at is not null)
);
create unique index one_admin on public.profiles (role) where role = 'admin';

create table public.user_state (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object'),
  rev integer not null default 0,
  updated_at timestamptz not null default now(),
  -- the same list as SYNC_DEVICE in src/js/lib/sync.js; save_state takes them out, and nothing else can put them in
  constraint stays_on_device check (not data ?| array['cls', 'bud', 'rf', 'rg', 'ev', 'mq', 'mt'])
);

create table public.user_progress (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  lessons integer not null default 0,
  tests integer not null default 0,
  xp integer not null default 0,
  streak integer not null default 0,
  active_at timestamptz
);

create table public.daily_usage (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  day date not null,
  opens integer not null default 0,
  lessons integer not null default 0,
  primary key (user_id, day)
);

create table public.features (
  key text primary key,
  name text not null,
  on_default boolean not null default true,
  sort integer not null default 0
);

create table public.user_features (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  key text not null references public.features (key) on delete cascade,
  is_on boolean not null,
  primary key (user_id, key)
);

-- No names: a deleted user must not live on in the log.
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid not null,
  action text not null,
  target uuid,
  detail jsonb not null default '{}'
);
create index audit_log_target on public.audit_log (target, id desc);

-- The oldest version of the app that may save. A page can stay open for days, and a page that is already open can't be
-- repaired: this is how a version that must no longer write is stopped, without touching anything it holds.
-- The app sends its number (CLIENT_V in src/js/account/client.js). To stop older versions, a new migration:
--   update private.client set min_v = <the new CLIENT_V>;
create table private.client (
  one boolean primary key default true check (one),
  min_v integer not null check (min_v >= 0)
);
insert into private.client (min_v) values (1);

create function private.client_min() returns integer
language sql stable security definer set search_path = '' as $$ select min_v from private.client; $$;

/* ---------- who is asking ---------- */

create function private.me_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.profiles p
    join auth.sessions s on s.user_id = p.user_id
    where p.user_id = (select auth.uid())
      and p.active
      and s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and s.created_at > now() - interval '30 days'
  );
$$;

create function private.admin_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.me_ok()
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (select 1 from public.profiles where user_id = (select auth.uid()) and role = 'admin');
$$;

create function private.need_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.admin_ok() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

create function private.log(p_action text, p_target uuid, p_detail jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, action, target, detail) values (auth.uid(), p_action, p_target, p_detail);
$$;

/* ---------- rows that go with a profile ---------- */

create function private.profile_added() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_state (user_id) values (new.user_id);
  insert into public.user_progress (user_id) values (new.user_id);
  return new;
end $$;
create trigger profile_added after insert on public.profiles
  for each row execute function private.profile_added();

create function private.keep_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' then
    raise exception 'the admin account cannot be deleted' using errcode = '42501';
  end if;
  return old;
end $$;
create trigger keep_admin before delete on public.profiles
  for each row execute function private.keep_admin();

/* ---------- progress and usage, worked out from the saved state ---------- */

-- The state comes from the user's device: a wrong type counts as nothing and never stops a save.
create function private.num(v jsonb) returns integer
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' then least(greatest(trunc((v #>> '{}')::numeric), 0), 1000000000)::integer else 0 end;
$$;

create function private.keys(v jsonb) returns integer
language plpgsql immutable set search_path = '' as $$
begin
  if v is null or jsonb_typeof(v) <> 'object' then return 0; end if;
  return (select count(*) from jsonb_object_keys(v));
end $$;

create function private.tests_passed(v jsonb) returns integer
language plpgsql immutable set search_path = '' as $$
begin
  if v is null or jsonb_typeof(v) <> 'object' then return 0; end if;
  return (select count(*) from jsonb_each(v) t where jsonb_typeof(t.value) = 'object' and jsonb_typeof(t.value -> 'pass') = 'string');
end $$;

create function private.state_saved() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Jerusalem')::date;
  n_opens integer := least(greatest(private.num(new.data -> 'opens') - private.num(old.data -> 'opens'), 0), 50);
  n_lessons integer := greatest(private.keys(new.data -> 'done') - private.keys(old.data -> 'done'), 0);
begin
  update public.user_progress set
    lessons = private.keys(new.data -> 'done'),
    tests = private.tests_passed(new.data -> 'ut'),
    xp = private.num(new.data -> 'xp'),
    streak = private.num(new.data -> 'streak'),
    active_at = now()
  where user_id = new.user_id;
  -- the first save can bring in progress made elsewhere (a restored backup): that is not today's work
  if old.rev = 0 then
    n_opens := 1;
    n_lessons := 0;
  end if;
  insert into public.daily_usage as d (user_id, day, opens, lessons)
  values (new.user_id, today, n_opens, n_lessons)
  on conflict (user_id, day) do update set opens = d.opens + excluded.opens, lessons = d.lessons + excluded.lessons;
  return new;
end $$;
create trigger state_saved after update of data on public.user_state
  for each row execute function private.state_saved();

/* ---------- what a user can call ---------- */

-- Everything the app needs after sign-in. Runs with the caller's rights: the policies below decide what it sees,
-- and an account that is off, or a session that was ended, gets null. A version below min neither saves nor joins what it loads.
create function public.load_me() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', p.user_id, 'name', p.name, 'role', p.role, 'minor', p.minor, 'terms', p.terms_version,
    'rev', s.rev, 'data', s.data, 'min', private.client_min(),
    'features', (
      select coalesce(jsonb_object_agg(f.key, coalesce(u.is_on, f.on_default)), '{}')
      from public.features f
      left join public.user_features u on u.key = f.key and u.user_id = p.user_id
    ))
  from public.profiles p
  join public.user_state s on s.user_id = p.user_id
  where p.user_id = (select auth.uid());
$$;

create function public.accept_terms(p_version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.me_ok() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_version is null or p_version !~ '^[0-9-]{4,20}$' then raise exception 'bad version' using errcode = '22023'; end if;
  update public.profiles set terms_version = p_version, terms_at = now() where user_id = auth.uid();
end $$;

-- Save the state if it was built on the newest one (p_rev). Otherwise nothing is written and the newest one comes
-- back, for the app to merge and try again.
create function public.save_state(p_data jsonb, p_rev integer, p_client integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  has_terms boolean;
  r public.user_state;
begin
  if not private.me_ok() then raise exception 'not allowed' using errcode = '42501'; end if;
  -- NT001: our own code, known to the app; the API passes it on with HTTP 400
  if coalesce(p_client, 0) < private.client_min() then raise exception 'old version' using errcode = 'NT001'; end if;
  select terms_version is not null into has_terms from public.profiles where user_id = me;
  if not has_terms then raise exception 'terms not accepted' using errcode = '42501'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'bad state' using errcode = '22023'; end if;
  if octet_length(p_data::text) > 262144 then raise exception 'state too big' using errcode = '22023'; end if;
  -- the app does not send these; whatever it sends, they stay on the device
  p_data := p_data - array['cls', 'bud', 'rf', 'rg', 'ev', 'mq', 'mt'];

  update public.user_state set data = p_data, rev = rev + 1, updated_at = now()
  where user_id = me and rev = p_rev returning * into r;
  if found then return jsonb_build_object('ok', true, 'rev', r.rev); end if;
  select * into r from public.user_state where user_id = me;
  return jsonb_build_object('ok', false, 'rev', r.rev, 'data', r.data);
end $$;

/* ---------- what the admin can call ---------- */

create function public.admin_check() returns boolean
language sql stable security definer set search_path = '' as $$ select private.admin_ok(); $$;

create function public.admin_users() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.user_id, 'username', split_part(a.email, '@', 1), 'name', p.name, 'role', p.role, 'active', p.active, 'minor', p.minor,
      'guardian', p.guardian_name, 'consentAt', p.guardian_consent_at, 'terms', p.terms_version,
      'joined', p.created_at, 'lastLogin', a.last_sign_in_at, 'activeAt', g.active_at,
      'lessons', g.lessons, 'tests', g.tests, 'xp', g.xp, 'streak', g.streak
    ) order by p.created_at), '[]')
    from public.profiles p
    join auth.users a on a.id = p.user_id
    join public.user_progress g on g.user_id = p.user_id
  );
end $$;

-- One user's card: the last 30 days and the feature switches (own = this user's exception, null when there is none).
create function public.admin_user(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return jsonb_build_object(
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'opens', d.opens, 'lessons', d.lessons) order by d.day), '[]')
      from public.daily_usage d where d.user_id = p_user and d.day > (now() at time zone 'Asia/Jerusalem')::date - 30),
    'features', (
      select coalesce(jsonb_agg(jsonb_build_object('key', f.key, 'name', f.name, 'def', f.on_default, 'own', u.is_on) order by f.sort, f.key), '[]')
      from public.features f left join public.user_features u on u.key = f.key and u.user_id = p_user));
end $$;

create function public.admin_features() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'name', name, 'def', on_default) order by sort, key), '[]') from public.features);
end $$;

create function public.admin_log(p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'action', l.action, 'target', l.target, 'name', p.name, 'detail', l.detail) order by l.id desc), '[]')
    from (select * from public.audit_log where p_before is null or id < p_before order by id desc limit 50) l
    left join public.profiles p on p.user_id = l.target);
end $$;

-- The sign-in itself is made by the "admin" edge function, which then calls this with the admin's own token.
create function public.admin_add_profile(p_user uuid, p_name text, p_minor boolean, p_guardian text, p_consent_version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  insert into public.profiles (user_id, name, active, minor, guardian_name, guardian_consent_at, guardian_consent_version)
  values (p_user, btrim(p_name), not p_minor or p_guardian is not null, p_minor,
    case when p_minor then btrim(p_guardian) end,
    case when p_minor and p_guardian is not null then now() end,
    case when p_minor and p_guardian is not null then p_consent_version end);
  perform private.log('create', p_user, jsonb_build_object('minor', p_minor, 'consent', p_minor and p_guardian is not null));
end $$;

-- Name and age group. Taking consent away (p_guardian null) from a minor also switches the account off.
create function public.admin_update_profile(p_user uuid, p_name text, p_minor boolean, p_guardian text, p_consent_version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  update public.profiles set
    name = btrim(p_name),
    minor = p_minor,
    active = active and (not p_minor or p_guardian is not null),
    guardian_name = case when p_minor then btrim(p_guardian) end,
    guardian_consent_at = case when p_minor and p_guardian is not null then
      case when guardian_name = btrim(p_guardian) and guardian_consent_version = p_consent_version then guardian_consent_at else now() end end,
    guardian_consent_version = case when p_minor and p_guardian is not null then p_consent_version end
  where user_id = p_user;
  if not found then raise exception 'no such user' using errcode = 'P0002'; end if;
  perform private.log('update', p_user, jsonb_build_object('minor', p_minor, 'consent', p_minor and p_guardian is not null));
end $$;

create function public.admin_set_active(p_user uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  update public.profiles set active = p_active where user_id = p_user;
  if not found then raise exception 'no such user' using errcode = 'P0002'; end if;
  if not p_active then delete from auth.sessions where user_id = p_user; end if;
  perform private.log(case when p_active then 'enable' else 'disable' end, p_user);
end $$;

create function public.admin_sign_out(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  delete from auth.sessions where user_id = p_user;
  perform private.log('signout', p_user);
end $$;

-- p_user null: the default for everyone. p_on null: drop the user's exception, back to the default.
create function public.admin_set_feature(p_user uuid, p_key text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  if p_user is null then
    if p_on is null then raise exception 'on or off' using errcode = '22023'; end if;
    update public.features set on_default = p_on where key = p_key;
    if not found then raise exception 'no such feature' using errcode = 'P0002'; end if;
  elsif p_on is null then
    delete from public.user_features where user_id = p_user and key = p_key;
  else
    insert into public.user_features (user_id, key, is_on) values (p_user, p_key, p_on)
    on conflict (user_id, key) do update set is_on = excluded.is_on;
  end if;
  perform private.log('feature', p_user, jsonb_build_object('key', p_key, 'on', p_on));
end $$;

-- For the steps the edge function does through the Auth API.
create function public.admin_note(p_action text, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  if p_action not in ('password', 'delete') then raise exception 'bad action' using errcode = '22023'; end if;
  perform private.log(p_action, p_user);
end $$;

-- Run once by the owner in the SQL editor, after adding the user under Authentication:
--   select private.make_admin('name@example.com', 'Name');
create function private.make_admin(p_email text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  select id into u from auth.users where lower(email) = lower(btrim(p_email));
  if u is null then raise exception 'no user with this email'; end if;
  insert into public.profiles (user_id, name, role) values (u, btrim(p_name), 'admin')
  on conflict (user_id) do update set role = 'admin', active = true;
end $$;

/* ---------- rights: nothing, then exactly what is needed ---------- */
-- Supabase gives anon and authenticated rights on everything new in public, so they are taken away first.

alter table public.profiles enable row level security;
alter table public.user_state enable row level security;
alter table public.user_progress enable row level security;
alter table public.daily_usage enable row level security;
alter table public.features enable row level security;
alter table public.user_features enable row level security;
alter table public.audit_log enable row level security;
alter table private.client enable row level security;

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- the secret key (backup and restore, scripts/accounts-backup.mjs); written out, not left to the project's defaults
grant select, insert, update, delete on all tables in schema public to service_role;

grant execute on function private.me_ok(), private.client_min() to authenticated; -- used by the policies and by load_me
grant select on public.profiles, public.user_state, public.features, public.user_features to authenticated;

create policy own on public.profiles for select to authenticated using (user_id = (select auth.uid()) and (select private.me_ok()));
create policy own on public.user_state for select to authenticated using (user_id = (select auth.uid()) and (select private.me_ok()));
create policy own on public.user_features for select to authenticated using (user_id = (select auth.uid()) and (select private.me_ok()));
create policy signed_in on public.features for select to authenticated using ((select private.me_ok()));

grant execute on function
  public.load_me(), public.accept_terms(text), public.save_state(jsonb, integer, integer),
  public.admin_check(), public.admin_users(), public.admin_user(uuid), public.admin_features(), public.admin_log(bigint),
  public.admin_add_profile(uuid, text, boolean, text, text), public.admin_update_profile(uuid, text, boolean, text, text),
  public.admin_set_active(uuid, boolean), public.admin_sign_out(uuid), public.admin_set_feature(uuid, text, boolean),
  public.admin_note(text, uuid)
to authenticated;

/* ---------- the features that can be switched ---------- */
-- A key is the app's route (src/js/app/router.js), or "class" for class mode.
insert into public.features (key, name, on_default, sort) values
  ('reels', 'רילס', true, 10),
  ('tool-slip', 'בדיקת התלוש שלי', true, 20),
  ('tool-tax', 'מדרגות מס', true, 21),
  ('tool-refund', 'החזר מס', true, 22),
  ('tool-rguide', 'מעקב החזר מס לפי שנה', true, 23),
  ('tool-money', 'הכסף שלי על השולחן', true, 24),
  ('tool-rights', 'זכויות', true, 25),
  ('tool-budget', 'תקציב', true, 26),
  ('tool-mortgage', 'משכנתא', true, 27),
  ('tool-invest', 'חיסכון והשקעות', true, 28),
  ('tool-compound', 'ריבית דריבית', true, 29),
  ('tool-retire', 'פרישה', true, 30),
  ('tool-scam', 'הודעות חשודות', true, 31),
  ('tool-jobq', '10 שאלות לפני עבודה חדשה', true, 32),
  ('tool-gloss', 'מילון מושגים', true, 33),
  ('class', 'מצב כיתה', false, 40);
