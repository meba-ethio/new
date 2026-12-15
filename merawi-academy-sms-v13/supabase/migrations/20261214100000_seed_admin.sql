/*
# Administrator account
- Registers mengistubirhan721@gmail.com as the school administrator.
- The password is NOT stored here. Create the login once in Supabase:
  Authentication -> Users -> Add user -> email mengistubirhan721@gmail.com, choose a password,
  tick "Auto Confirm User". (Only a confirmed e-mail gets a role.)
*/
INSERT INTO app_users (full_name, email, role, active)
VALUES ('Mengistu Birhan', 'mengistubirhan721@gmail.com', 'admin', true)
ON CONFLICT (email) DO UPDATE SET role = 'admin', active = true
WHERE app_users.role <> 'admin' OR NOT app_users.active;
