/*
# Student role, Fees & Payments, Transport, Staff & Payroll, Class Schedule

1. Roles
- app_users.role now allows: admin, teacher, student (staff kept for older accounts).
- app_users.student_id links a student login to a students row.
- Only admins can INSERT/UPDATE/DELETE app_users (roles are assigned by admin only).

2. New tables (all RLS enabled)
- fees, payments            -> admin full; student reads OWN rows only
- transport_routes, student_transport -> admin full; student reads own route
- staff_members, payroll    -> admin only
- class_schedule            -> admin full; teacher reads own classes; student reads own class

3. Tightened policies
- students/marks/attendance/report_remarks: student sees ONLY own rows.
- materials/announcements: teacher sees own; student sees own class (announcements also school-wide);
  no more "any role reads everything".
- teachers/class_assignments: teacher sees only own rows; student sees only teachers of own class.
*/

-- ---------- roles ----------
ALTER TABLE app_users DROP CONSTRAINT IF EXISTS app_users_role_check;
ALTER TABLE app_users ADD CONSTRAINT app_users_role_check CHECK (role IN ('admin','teacher','student','staff'));
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS student_id uuid REFERENCES students(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.my_student_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT student_id FROM public.my_profile() WHERE role = 'student'
$$;

CREATE OR REPLACE FUNCTION public.my_class_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id FROM students s JOIN classes c ON c.grade = s.grade AND c.section = s.section
  WHERE s.id = my_student_id() LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.student_has_teacher(tid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT my_class_id() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM classes c WHERE c.id = my_class_id() AND c.homeroom_teacher_id = tid)
    OR EXISTS (SELECT 1 FROM class_assignments a WHERE a.class_id = my_class_id() AND a.teacher_id = tid))
$$;

CREATE OR REPLACE FUNCTION public.teaches_class(cid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT my_teacher_id() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM classes c WHERE c.id = cid AND c.homeroom_teacher_id = my_teacher_id())
    OR EXISTS (SELECT 1 FROM class_assignments a WHERE a.class_id = cid AND a.teacher_id = my_teacher_id()))
$$;
GRANT EXECUTE ON FUNCTION public.my_student_id(), public.my_class_id(), public.student_has_teacher(uuid), public.teaches_class(uuid) TO authenticated;

-- ---------- new tables ----------
CREATE TABLE IF NOT EXISTS fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  title text NOT NULL,
  term text,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  fee_id uuid REFERENCES fees(id) ON DELETE SET NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  method text NOT NULL DEFAULT 'cash',
  receipt_no text NOT NULL DEFAULT ('RC-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),
  paid_at date NOT NULL DEFAULT current_date,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS transport_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  vehicle text,
  driver_name text,
  driver_phone text,
  monthly_fare numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS student_transport (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  route_id uuid NOT NULL REFERENCES transport_routes(id) ON DELETE CASCADE,
  pickup_point text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id)
);
CREATE TABLE IF NOT EXISTS staff_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  position text,
  phone text,
  base_salary numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','on_leave','resigned')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS payroll (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  month text NOT NULL,                       -- e.g. 2026-12
  base_salary numeric(12,2) NOT NULL DEFAULT 0,
  allowances numeric(12,2) NOT NULL DEFAULT 0,
  deductions numeric(12,2) NOT NULL DEFAULT 0,
  paid boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (staff_id, month)
);
CREATE TABLE IF NOT EXISTS class_schedule (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  day text NOT NULL CHECK (day IN ('Mon','Tue','Wed','Thu','Fri','Sat')),
  period integer NOT NULL DEFAULT 1,
  start_time text,
  end_time text,
  course_id uuid REFERENCES courses(id) ON DELETE SET NULL,
  teacher_id uuid REFERENCES teachers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS fees_student_idx ON fees(student_id);
CREATE INDEX IF NOT EXISTS payments_student_idx ON payments(student_id);
CREATE INDEX IF NOT EXISTS schedule_class_idx ON class_schedule(class_id);

-- ---------- RLS ----------
DO $$
DECLARE r record; t text;
BEGIN
  FOR r IN SELECT policyname, tablename FROM pg_policies WHERE schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;

  FOREACH t IN ARRAY ARRAY['students','marks','attendance','report_remarks','departments','teachers','classes','courses',
      'class_assignments','app_users','school_settings','materials','announcements',
      'fees','payments','transport_routes','student_transport','staff_members','payroll','class_schedule'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('CREATE POLICY admin_all ON public.%I FOR ALL TO authenticated USING (my_role() = ''admin'') WITH CHECK (my_role() = ''admin'')', t);
  END LOOP;

  -- non-sensitive reference data: any signed-in, active user may read
  FOREACH t IN ARRAY ARRAY['departments','classes','courses','school_settings'] LOOP
    EXECUTE format('CREATE POLICY any_role_read ON public.%I FOR SELECT TO authenticated USING (my_role() IS NOT NULL)', t);
  END LOOP;

  -- legacy read-only staff role
  FOREACH t IN ARRAY ARRAY['students','marks','attendance','report_remarks'] LOOP
    EXECUTE format('CREATE POLICY staff_read ON public.%I FOR SELECT TO authenticated USING (my_role() = ''staff'')', t);
  END LOOP;

  -- teacher: own classes' students only
  FOREACH t IN ARRAY ARRAY['marks','attendance','report_remarks'] LOOP
    EXECUTE format('CREATE POLICY teacher_own ON public.%I FOR ALL TO authenticated USING (my_role() = ''teacher'' AND teaches_student(student_id)) WITH CHECK (my_role() = ''teacher'' AND teaches_student(student_id))', t);
    -- student: own rows, read only
    EXECUTE format('CREATE POLICY student_own_read ON public.%I FOR SELECT TO authenticated USING (my_role() = ''student'' AND student_id = my_student_id())', t);
  END LOOP;
END $$;

CREATE POLICY students_read ON students FOR SELECT TO authenticated
  USING (my_role() = 'staff'
      OR (my_role() = 'teacher' AND teaches_student(id))
      OR (my_role() = 'student' AND id = my_student_id()));

-- teachers / assignments
CREATE POLICY teacher_self ON teachers FOR SELECT TO authenticated
  USING (my_role() = 'staff' OR (my_role() = 'teacher' AND id = my_teacher_id()) OR (my_role() = 'student' AND student_has_teacher(id)));
CREATE POLICY teacher_assignments ON class_assignments FOR SELECT TO authenticated
  USING (my_role() = 'staff' OR (my_role() = 'teacher' AND teacher_id = my_teacher_id()) OR (my_role() = 'student' AND class_id = my_class_id()));

-- materials & announcements
CREATE POLICY teacher_own ON materials FOR ALL TO authenticated
  USING (my_role() = 'teacher' AND teacher_id = my_teacher_id() AND teaches_class(class_id))
  WITH CHECK (my_role() = 'teacher' AND teacher_id = my_teacher_id() AND teaches_class(class_id));
CREATE POLICY teacher_own ON announcements FOR ALL TO authenticated
  USING (my_role() = 'teacher' AND teacher_id = my_teacher_id() AND teaches_class(class_id))
  WITH CHECK (my_role() = 'teacher' AND teacher_id = my_teacher_id() AND teaches_class(class_id));
CREATE POLICY student_class_read ON materials FOR SELECT TO authenticated
  USING (my_role() = 'student' AND class_id = my_class_id());
CREATE POLICY student_class_read ON announcements FOR SELECT TO authenticated
  USING (my_role() = 'student' AND (class_id = my_class_id() OR class_id IS NULL));
CREATE POLICY staff_read ON announcements FOR SELECT TO authenticated USING (my_role() = 'staff');
CREATE POLICY staff_read ON materials FOR SELECT TO authenticated USING (my_role() = 'staff');

-- finance & transport: students see only their own
CREATE POLICY student_own_read ON fees FOR SELECT TO authenticated
  USING (my_role() = 'student' AND student_id = my_student_id());
CREATE POLICY student_own_read ON payments FOR SELECT TO authenticated
  USING (my_role() = 'student' AND student_id = my_student_id());
CREATE POLICY student_own_read ON student_transport FOR SELECT TO authenticated
  USING (my_role() = 'student' AND student_id = my_student_id());
CREATE POLICY student_route_read ON transport_routes FOR SELECT TO authenticated
  USING (my_role() = 'student' AND EXISTS (SELECT 1 FROM student_transport st WHERE st.route_id = transport_routes.id AND st.student_id = my_student_id()));

-- schedule
CREATE POLICY teacher_read ON class_schedule FOR SELECT TO authenticated
  USING (my_role() = 'teacher' AND teaches_class(class_id));
CREATE POLICY student_read ON class_schedule FOR SELECT TO authenticated
  USING (my_role() = 'student' AND class_id = my_class_id());

-- users: everyone reads only their own profile; ONLY admin_all can write (role assignment)
CREATE POLICY own_profile ON app_users FOR SELECT TO authenticated
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- storage: files are readable only via signed URLs for signed-in users; writes by admin/teacher
UPDATE storage.buckets SET public = false WHERE id = 'materials';
DROP POLICY IF EXISTS "materials_files_read" ON storage.objects;
DROP POLICY IF EXISTS "materials_files_write" ON storage.objects;
CREATE POLICY "materials_files_read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'materials' AND my_role() IS NOT NULL);
CREATE POLICY "materials_files_write" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'materials' AND my_role() IN ('admin','teacher'))
  WITH CHECK (bucket_id = 'materials' AND my_role() IN ('admin','teacher'));
