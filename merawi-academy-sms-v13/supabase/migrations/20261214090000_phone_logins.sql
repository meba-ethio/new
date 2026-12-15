/*
# Phone-number logins created by the administrator
- Teachers, students and parents sign in with the PHONE NUMBER the school registered and a password
  the administrator sets. Internally the phone number becomes a private e-mail address
  (<digits>@merawi-phone.example.com) so the existing e-mail based security (RLS, my_profile) keeps working.
- Accounts are created / passwords reset ONLY by the `admin-users` Edge Function, which first checks the caller is an active admin.
- app_users.phone keeps the number for display.
*/
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS phone text;
CREATE INDEX IF NOT EXISTS app_users_phone_idx ON app_users(phone);

-- lets the Edge Function (service role only) find the auth account of an e-mail
CREATE OR REPLACE FUNCTION public.auth_user_id_by_email(p_email text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(p_email) LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.auth_user_id_by_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_user_id_by_email(text) TO service_role;
