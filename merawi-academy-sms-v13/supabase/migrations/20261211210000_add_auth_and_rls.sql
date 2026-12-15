/*
# Authentication + role-based security
- app_users gets teacher_id (links a login to a teacher record).
- Sign-up is invite-only: an email must exist in app_users (active). The very first
  sign-up, while no admin exists, becomes the admin.
- Removes all anonymous access. Policies:
  admin   -> full access to everything
  teacher -> only their own classes' students, marks, attendance, remarks; own materials/announcements
  staff   -> read-only on students, marks, attendance, remarks
*/
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS teacher_id uuid REFERENCES teachers(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.my_profile() RETURNS SETOF app_users
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM app_users WHERE active AND lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) LIMIT 1
$$;
CREATE OR REPLACE FUNCTION public.my_role() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT role FROM public.my_profile() $$;
CREATE OR REPLACE FUNCTION public.my_teacher_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT teacher_id FROM public.my_profile() $$;
CREATE OR REPLACE FUNCTION public.teaches_student(sid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM students s JOIN classes c ON c.grade = s.grade AND c.section = s.section
    WHERE s.id = sid AND my_teacher_id() IS NOT NULL
      AND (c.homeroom_teacher_id = my_teacher_id()
           OR EXISTS (SELECT 1 FROM class_assignments a WHERE a.class_id = c.id AND a.teacher_id = my_teacher_id()))
  )
$$;
GRANT EXECUTE ON FUNCTION public.my_profile(), public.my_role(), public.my_teacher_id(), public.teaches_student(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_signup() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_users WHERE role = 'admin' AND active) THEN
    INSERT INTO app_users (full_name, email, role, active)
    VALUES (coalesce(NEW.raw_user_meta_data ->> 'full_name', 'Administrator'), lower(NEW.email), 'admin', true)
    ON CONFLICT (email) DO UPDATE SET role = 'admin', active = true;
  ELSIF NOT EXISTS (SELECT 1 FROM app_users WHERE active AND lower(email) = lower(NEW.email)) THEN
    RAISE EXCEPTION 'This email has not been invited by an administrator';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_signup ON auth.users;
CREATE TRIGGER guard_signup BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.guard_signup();

DO $$
DECLARE r record; t text;
BEGIN
  FOR r IN SELECT policyname, tablename FROM pg_policies WHERE schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;

  FOREACH t IN ARRAY ARRAY['students','marks','attendance','report_remarks','departments','teachers','classes','courses',
                           'class_assignments','app_users','school_settings','materials','announcements'] LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('CREATE POLICY admin_all ON public.%I FOR ALL TO authenticated USING (my_role() = ''admin'') WITH CHECK (my_role() = ''admin'')', t);
  END LOOP;

  FOREACH t IN ARRAY ARRAY['departments','teachers','classes','courses','class_assignments','school_settings','materials','announcements'] LOOP
    EXECUTE format('CREATE POLICY any_role_read ON public.%I FOR SELECT TO authenticated USING (my_role() IS NOT NULL)', t);
  END LOOP;

  FOREACH t IN ARRAY ARRAY['marks','attendance','report_remarks'] LOOP
    EXECUTE format('CREATE POLICY staff_read ON public.%I FOR SELECT TO authenticated USING (my_role() = ''staff'')', t);
    EXECUTE format('CREATE POLICY teacher_own ON public.%I FOR ALL TO authenticated USING (my_role() = ''teacher'' AND teaches_student(student_id)) WITH CHECK (my_role() = ''teacher'' AND teaches_student(student_id))', t);
  END LOOP;

  FOREACH t IN ARRAY ARRAY['materials','announcements'] LOOP
    EXECUTE format('CREATE POLICY teacher_own ON public.%I FOR ALL TO authenticated USING (my_role() = ''teacher'' AND teacher_id = my_teacher_id()) WITH CHECK (my_role() = ''teacher'' AND teacher_id = my_teacher_id())', t);
  END LOOP;
END $$;

CREATE POLICY students_read ON students FOR SELECT TO authenticated
  USING (my_role() = 'staff' OR (my_role() = 'teacher' AND teaches_student(id)));
CREATE POLICY own_profile ON app_users FOR SELECT TO authenticated
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

DROP POLICY IF EXISTS "materials_files_all" ON storage.objects;
DROP POLICY IF EXISTS "materials_files_read" ON storage.objects;
DROP POLICY IF EXISTS "materials_files_write" ON storage.objects;
CREATE POLICY "materials_files_read" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'materials');
CREATE POLICY "materials_files_write" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'materials' AND my_role() IN ('admin','teacher'))
  WITH CHECK (bucket_id = 'materials' AND my_role() IN ('admin','teacher'));
