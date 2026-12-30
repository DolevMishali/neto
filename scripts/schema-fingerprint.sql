-- One value for the structure of the accounts database: columns, functions, row rules and triggers. Reads no user data.
-- Run in the SQL Editor of the pilot after applying a migration: the result must be the SCHEMA that npm run release:gate shows.
select md5(string_agg(kind || ' ' || h, ',' order by kind)) as fingerprint from (
  select kind, md5(string_agg(x, chr(10) order by x collate "C")) as h from (
    select 'functions' as kind, n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') '||p.prosecdef||' '||md5(replace(p.prosrc, chr(13), '')) as x
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
    union all select 'columns', table_name||'.'||column_name||' '||data_type||' '||is_nullable||' '||coalesce(column_default, '')
      from information_schema.columns where table_schema = 'public'
    union all select 'policies', tablename||' '||policyname||' '||cmd||' '||coalesce(qual, '')||' '||coalesce(with_check, '')
      from pg_policies where schemaname = 'public'
    union all select 'triggers', c.relname||' '||t.tgname||' '||t.tgfoid::regproc::text
      from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
      where not t.tgisinternal and n.nspname = 'public'
  ) parts group by kind
) kinds;
