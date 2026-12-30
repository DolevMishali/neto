-- DELETES THE PROGRESS OF EVERYBODY, for good: lessons, points, coins, answers and activity. Accounts, passwords, parents'
-- consent and who is signed in stay. Run by hand, once, in the SQL Editor, when the first version with CLIENT_V goes up
-- (docs/pilot-release.md). Not a migration, so it can never run by itself.
begin;
update public.user_state set data = '{}', rev = rev + 1, updated_at = now(); -- a higher rev: no older copy can be saved over it
delete from public.daily_usage;
update public.user_progress set active_at = null; -- the rest became 0 with the state
commit;
select count(*) as accounts, count(*) filter (where s.data = '{}') as empty, coalesce(sum(p.xp + p.lessons), 0) as left_over
from public.user_state s join public.user_progress p using (user_id);
