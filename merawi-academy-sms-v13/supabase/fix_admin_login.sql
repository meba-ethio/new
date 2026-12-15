/*
  Run this ONCE in Supabase -> SQL Editor if the administrator can sign in
  but never reaches the dashboard ("Your account has no access yet").
  Change the e-mail on the first line if the admin uses another address.
*/
do $$
declare admin_email text := lower('mengistubirhan721@gmail.com');
begin
  -- 1. a role is only given to a CONFIRMED e-mail
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now())
  where lower(email) = admin_email;

  -- 2. the e-mail must be an ACTIVE administrator in app_users
  insert into app_users (full_name, email, role, active)
  values ('Mengistu Birhan', admin_email, 'admin', true)
  on conflict (email) do update set role = 'admin', active = true;
end $$;

-- 3. check: this must return ONE row with confirmed = true, role = admin, active = true
select u.email, (u.email_confirmed_at is not null) as confirmed, a.role, a.active
from auth.users u
left join app_users a on lower(a.email) = lower(u.email)
where lower(u.email) = lower('mengistubirhan721@gmail.com');
