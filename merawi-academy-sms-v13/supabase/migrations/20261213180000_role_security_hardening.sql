/*
# Role security hardening (database level)

1. Identity
   - my_profile() only resolves a role for a CONFIRMED e-mail address (nobody can claim an invited
     e-mail by signing up with it first; they could never confirm it).
   - my_teacher_id() only returns a value for the 'teacher' role.
   - e-mails in app_users are always stored trimmed + lower-case.
   - Sign-up bootstrap: the very first admin is created only while app_users is completely empty.
2. Role consistency
   - teacher_id is only allowed on teacher accounts, student_id only on student accounts (CHECK).
   - parent_students can only point at users that really have the Parent role; links are removed
     when a user stops being a parent.
   - A payment proof may only reference a fee that belongs to the same student.
3. Admin protection
   - The last active administrator can never be demoted, deactivated or deleted.
   - Nobody can change their OWN role / active flag or delete their own account.
4. Least privilege
   - Internal SECURITY DEFINER / trigger functions are no longer callable through the API.
   - anon has no table privileges; RLS is enabled on every table in public.
   - notifications: users can only flip `read`, never rewrite title/body.
   - Storage `materials`: a file is readable only if the user can see its materials row; teachers may
     upload only into folders of classes they teach.
5. security_audit(): admin-only self-check that lists any remaining weakness.
*/

-- ============ 1. identity ============
CREATE OR REPLACE FUNCTION public.my_profile() RETURNS SETOF app_users
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.* FROM app_users a
  WHERE a.active
    AND lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL)
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.my_teacher_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT teacher_id FROM public.my_profile() WHERE role = 'teacher'
$$;

CREATE OR REPLACE FUNCTION public.normalize_app_user() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.email := lower(btrim(NEW.email));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS normalize_app_user ON app_users;
CREATE TRIGGER normalize_app_user BEFORE INSERT OR UPDATE ON app_users FOR EACH ROW EXECUTE FUNCTION public.normalize_app_user();
UPDATE app_users SET email = lower(btrim(email)) WHERE email <> lower(btrim(email));

CREATE OR REPLACE FUNCTION public.guard_signup() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_users) THEN
    -- first ever account of a fresh installation becomes the administrator
    INSERT INTO app_users (full_name, email, role, active)
    VALUES (coalesce(NEW.raw_user_meta_data ->> 'full_name', 'Administrator'), lower(NEW.email), 'admin', true);
  ELSIF NOT EXISTS (SELECT 1 FROM app_users WHERE active AND lower(email) = lower(NEW.email)) THEN
    RAISE EXCEPTION 'This email has not been invited by an administrator';
  END IF;
  RETURN NEW;
END $$;

-- ============ 2. role consistency ============
UPDATE app_users SET teacher_id = NULL WHERE role <> 'teacher' AND teacher_id IS NOT NULL;
UPDATE app_users SET student_id = NULL WHERE role <> 'student' AND student_id IS NOT NULL;
ALTER TABLE app_users DROP CONSTRAINT IF EXISTS app_users_role_links_check;
ALTER TABLE app_users ADD CONSTRAINT app_users_role_links_check
  CHECK ((role = 'teacher' OR teacher_id IS NULL) AND (role = 'student' OR student_id IS NULL));

CREATE OR REPLACE FUNCTION public.validate_parent_link() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_users WHERE id = NEW.parent_id AND role = 'parent') THEN
    RAISE EXCEPTION 'The selected user does not have the Parent role';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validate_parent_link ON parent_students;
CREATE TRIGGER validate_parent_link BEFORE INSERT OR UPDATE ON parent_students FOR EACH ROW EXECUTE FUNCTION public.validate_parent_link();

CREATE OR REPLACE FUNCTION public.drop_parent_links() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.role = 'parent' AND NEW.role <> 'parent' THEN
    DELETE FROM parent_students WHERE parent_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS drop_parent_links ON app_users;
CREATE TRIGGER drop_parent_links AFTER UPDATE OF role ON app_users FOR EACH ROW EXECUTE FUNCTION public.drop_parent_links();

CREATE OR REPLACE FUNCTION public.validate_submission() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.fee_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM fees WHERE id = NEW.fee_id AND student_id = NEW.student_id) THEN
    RAISE EXCEPTION 'The selected fee does not belong to this student';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validate_submission ON payment_submissions;
CREATE TRIGGER validate_submission BEFORE INSERT ON payment_submissions FOR EACH ROW EXECUTE FUNCTION public.validate_submission();

-- ============ 3. admin protection ============
CREATE OR REPLACE FUNCTION public.guard_admin_accounts() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid;
BEGIN
  IF OLD.role = 'admin' AND OLD.active
     AND (TG_OP = 'DELETE' OR NEW.role <> 'admin' OR NOT NEW.active)
     AND NOT EXISTS (SELECT 1 FROM app_users WHERE role = 'admin' AND active AND id <> OLD.id) THEN
    RAISE EXCEPTION 'At least one active administrator must remain';
  END IF;
  me := my_user_id();   -- NULL when run from the SQL editor / service role
  IF me IS NOT NULL AND OLD.id = me
     AND (TG_OP = 'DELETE' OR NEW.role <> OLD.role OR NEW.active <> OLD.active) THEN
    RAISE EXCEPTION 'You cannot change your own role, deactivate or delete your own account';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
DROP TRIGGER IF EXISTS guard_admin_accounts ON app_users;
CREATE TRIGGER guard_admin_accounts BEFORE UPDATE OR DELETE ON app_users FOR EACH ROW EXECUTE FUNCTION public.guard_admin_accounts();

-- ============ 4. least privilege ============
-- 4a. internal functions are not part of the API
REVOKE EXECUTE ON FUNCTION
  public.notify_student_circle(uuid, text, text, text), public.notify_admins(text, text, text),
  public.audit_trigger(), public.trg_payment_notify(), public.trg_fee_notify(), public.trg_absent_notify(),
  public.trg_submission_notify(), public.guard_signup(), public.guard_admin_accounts(), public.validate_parent_link(),
  public.drop_parent_links(), public.validate_submission(), public.normalize_app_user()
FROM PUBLIC, anon, authenticated;

-- 4b. client-callable functions: signed-in users only
REVOKE EXECUTE ON FUNCTION
  public.my_profile(), public.my_role(), public.my_teacher_id(), public.my_student_id(), public.my_user_id(), public.my_class_id(),
  public.teaches_student(uuid), public.teaches_class(uuid), public.student_has_teacher(uuid), public.is_my_child(uuid),
  public.parent_has_class(uuid), public.parent_has_teacher(uuid), public.review_payment_submission(uuid, boolean, text),
  public.log_event(text, text), public.log_client_error(text, text, text, text)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.my_profile(), public.my_role(), public.my_teacher_id(), public.my_student_id(), public.my_user_id(), public.my_class_id(),
  public.teaches_student(uuid), public.teaches_class(uuid), public.student_has_teacher(uuid), public.is_my_child(uuid),
  public.parent_has_class(uuid), public.parent_has_teacher(uuid), public.review_payment_submission(uuid, boolean, text),
  public.log_event(text, text), public.log_client_error(text, text, text, text)
TO authenticated;

-- 4c. anon sees nothing; RLS everywhere
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;
END $$;

-- 4d. notifications: only the `read` flag is editable by users
REVOKE UPDATE ON notifications FROM authenticated;
GRANT UPDATE (read) ON notifications TO authenticated;

-- 4e. storage: materials
DROP POLICY IF EXISTS "materials_files_read" ON storage.objects;
DROP POLICY IF EXISTS "materials_files_write" ON storage.objects;
DROP POLICY IF EXISTS "materials_files_insert" ON storage.objects;
DROP POLICY IF EXISTS "materials_files_update" ON storage.objects;
DROP POLICY IF EXISTS "materials_files_delete" ON storage.objects;

CREATE POLICY "materials_files_read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'materials' AND (
    my_role() = 'admin'
    OR EXISTS (SELECT 1 FROM public.materials m WHERE m.file_path = storage.objects.name)));   -- RLS of materials decides who sees the row

CREATE POLICY "materials_files_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'materials' AND (
    my_role() = 'admin'
    OR (my_role() = 'teacher' AND CASE
          WHEN (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$' THEN teaches_class(((storage.foldername(name))[1])::uuid)
          ELSE false END)));

CREATE POLICY "materials_files_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'materials' AND (
    my_role() = 'admin'
    OR (my_role() = 'teacher' AND EXISTS (SELECT 1 FROM public.materials m WHERE m.file_path = storage.objects.name))))
  WITH CHECK (bucket_id = 'materials' AND my_role() IN ('admin', 'teacher'));

CREATE POLICY "materials_files_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'materials' AND (
    my_role() = 'admin'
    OR (my_role() = 'teacher' AND EXISTS (SELECT 1 FROM public.materials m WHERE m.file_path = storage.objects.name))));

-- ============ 5. self-check ============
CREATE OR REPLACE FUNCTION public.security_audit() RETURNS TABLE (check_name text, status text, detail text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v text; n int;
BEGIN
  IF my_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Only an administrator can run the security check'; END IF;

  SELECT string_agg(c.relname, ', ') INTO v FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
   WHERE ns.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity;
  RETURN QUERY SELECT 'Row-level security on all tables', CASE WHEN v IS NULL THEN 'ok' ELSE 'fail' END, coalesce('Missing on: ' || v, 'Every table in public is protected');

  SELECT string_agg(DISTINCT table_name, ', ') INTO v FROM information_schema.role_table_grants WHERE grantee = 'anon' AND table_schema = 'public';
  RETURN QUERY SELECT 'Anonymous (signed-out) table access', CASE WHEN v IS NULL THEN 'ok' ELSE 'fail' END, coalesce('anon can access: ' || v, 'Signed-out visitors have no table access');

  SELECT string_agg(p.proname, ', ') INTO v FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
   WHERE ns.nspname = 'public' AND p.prosecdef AND has_function_privilege('anon', p.oid, 'EXECUTE');
  RETURN QUERY SELECT 'Privileged functions callable while signed out', CASE WHEN v IS NULL THEN 'ok' ELSE 'fail' END, coalesce('Callable by anon: ' || v, 'None');

  SELECT string_agg(p.proname, ', ') INTO v FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
   WHERE ns.nspname = 'public' AND p.prosecdef AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
     AND p.proname NOT IN ('my_profile','my_role','my_teacher_id','my_student_id','my_user_id','my_class_id','teaches_student','teaches_class',
                           'student_has_teacher','is_my_child','parent_has_class','parent_has_teacher','review_payment_submission',
                           'log_event','log_client_error','security_audit');
  RETURN QUERY SELECT 'Internal functions exposed to signed-in users', CASE WHEN v IS NULL THEN 'ok' ELSE 'fail' END, coalesce('Exposed: ' || v, 'None');

  SELECT string_agg(DISTINCT tablename || '.' || policyname, ', ') INTO v FROM pg_policies
   WHERE schemaname = 'public' AND (roles @> ARRAY['anon']::name[] OR roles @> ARRAY['public']::name[]);
  RETURN QUERY SELECT 'Policies open to signed-out users', CASE WHEN v IS NULL THEN 'ok' ELSE 'fail' END, coalesce('Open policies: ' || v, 'None');

  SELECT string_agg(name, ', ') INTO v FROM storage.buckets WHERE public;
  RETURN QUERY SELECT 'Public storage buckets', CASE WHEN v IS NULL THEN 'ok' ELSE 'warn' END, coalesce('Public: ' || v, 'All buckets are private');

  SELECT count(*) INTO n FROM app_users WHERE role = 'admin' AND active;
  RETURN QUERY SELECT 'Administrator accounts', CASE WHEN n = 0 THEN 'fail' WHEN n = 1 THEN 'warn' ELSE 'ok' END,
    n || ' active administrator(s)' || CASE WHEN n = 1 THEN ' - add a second one so you are never locked out' ELSE '' END;

  SELECT string_agg(full_name, ', ') INTO v FROM app_users WHERE active AND ((role = 'teacher' AND teacher_id IS NULL) OR (role = 'student' AND student_id IS NULL));
  RETURN QUERY SELECT 'Teacher / student accounts without a linked record', CASE WHEN v IS NULL THEN 'ok' ELSE 'warn' END, coalesce('Not linked (they see no data): ' || v, 'All linked');

  SELECT string_agg(u.full_name, ', ') INTO v FROM app_users u
   WHERE u.active AND u.role = 'parent' AND NOT EXISTS (SELECT 1 FROM parent_students ps WHERE ps.parent_id = u.id);
  RETURN QUERY SELECT 'Parent accounts without a child', CASE WHEN v IS NULL THEN 'ok' ELSE 'warn' END, coalesce('No child linked: ' || v, 'All linked');

  SELECT string_agg(a.email, ', ') INTO v FROM app_users a WHERE a.active
   AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE lower(u.email) = a.email AND u.email_confirmed_at IS NOT NULL);
  RETURN QUERY SELECT 'Invited users who have not confirmed their e-mail yet', 'info', coalesce(v, 'None');
END $$;
REVOKE EXECUTE ON FUNCTION public.security_audit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.security_audit() TO authenticated;
