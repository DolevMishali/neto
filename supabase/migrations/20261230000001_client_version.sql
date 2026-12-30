-- The oldest version of the app that may save. A page can stay open for days, and a page that is already open can't be
-- repaired: this is how a version that must no longer write is stopped, without touching anything it holds.
-- The app sends its number (CLIENT_V in src/js/account/client.js). To stop older versions, a new migration:
--   update private.client set min_v = <the new CLIENT_V>;
create table private.client (
  one boolean primary key default true check (one),
  min_v integer not null check (min_v >= 0)
);
alter table private.client enable row level security;
revoke all on private.client from public, anon, authenticated;
insert into private.client (min_v) values (1); -- the version of 27.12.2026 sends no number, which is 0

create function private.client_min() returns integer
language sql stable security definer set search_path = '' as $$ select min_v from private.client; $$;
revoke all on function private.client_min() from public, anon, authenticated;
grant execute on function private.client_min() to authenticated; -- load_me runs with the caller's rights

create function public.save_state(p_data jsonb, p_rev integer, p_client integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  is_minor boolean;
  has_terms boolean;
  r public.user_state;
begin
  if not private.me_ok() then raise exception 'not allowed' using errcode = '42501'; end if;
  -- NT001: our own code, known to the app; the API passes it on with HTTP 400
  if coalesce(p_client, 0) < private.client_min() then raise exception 'old version' using errcode = 'NT001'; end if;
  select minor, terms_version is not null into is_minor, has_terms from public.profiles where user_id = me;
  if not has_terms then raise exception 'terms not accepted' using errcode = '42501'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'bad state' using errcode = '22023'; end if;
  if octet_length(p_data::text) > 262144 then raise exception 'state too big' using errcode = '22023'; end if;
  -- under 18: the budget and the answers in tools stay on the device
  if is_minor then p_data := p_data - array['bud', 'rf', 'rg', 'ev', 'mq', 'mt']; end if;

  update public.user_state set data = p_data, rev = rev + 1, updated_at = now()
  where user_id = me and rev = p_rev returning * into r;
  if found then return jsonb_build_object('ok', true, 'rev', r.rev); end if;
  select * into r from public.user_state where user_id = me;
  return jsonb_build_object('ok', false, 'rev', r.rev, 'data', r.data);
end $$;
revoke all on function public.save_state(jsonb, integer, integer) from public, anon, authenticated;
grant execute on function public.save_state(jsonb, integer, integer) to authenticated;

-- as the version of 27.12.2026 calls it: without a number
create or replace function public.save_state(p_data jsonb, p_rev integer) returns jsonb
language sql security definer set search_path = '' as $$ select public.save_state(p_data, p_rev, 0); $$;

-- the same as before, and min: a version below it neither saves nor joins what it loads
create or replace function public.load_me() returns jsonb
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
