/*
# Parent role + Parent Portal

1. Roles
- app_users.role now also allows 'parent'.
- New table parent_students links a parent login (app_users row) to one or more children.
  Only admins can create/edit/delete links (roles and links are assigned by admin only).

2. Security (RLS) - a parent can READ ONLY their own children's:
  student record, marks, attendance, report remarks, fees, payments,
  class announcements/materials/schedule and the children's teachers.
  A parent can never see other students, and can never write anything.
*/

ALTER TABLE app_users DROP CONSTRAINT IF EXISTS app_users_role_check;
ALTER TABLE app_users ADD CONSTRAINT app_users_role_check CHECK (role IN ('admin','teacher','student','parent','staff'));

CREATE TABLE IF NOT EXISTS parent_students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  relationship text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (parent_id, student_id)
);
CREATE INDEX IF NOT EXISTS parent_students_parent_idx ON parent_students(parent_id);
CREATE INDEX IF NOT EXISTS parent_students_student_idx ON parent_students(student_id);

-- ---------- helper functions ----------
CREATE OR REPLACE FUNCTION public.is_my_child(sid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM parent_students ps
    WHERE ps.student_id = sid AND ps.parent_id = (SELECT id FROM public.my_profile() WHERE role = 'parent')
  )
$$;

CREATE OR REPLACE FUNCTION public.parent_has_class(cid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM parent_students ps
    JOIN students s ON s.id = ps.student_id
    JOIN classes c ON c.grade = s.grade AND c.section = s.section
    WHERE c.id = cid AND ps.parent_id = (SELECT id FROM public.my_profile() WHERE role = 'parent')
  )
$$;

CREATE OR REPLACE FUNCTION public.parent_has_teacher(tid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM parent_students ps
    JOIN students s ON s.id = ps.student_id
    JOIN classes c ON c.grade = s.grade AND c.section = s.section
    WHERE ps.parent_id = (SELECT id FROM public.my_profile() WHERE role = 'parent')
      AND (c.homeroom_teacher_id = tid
           OR EXISTS (SELECT 1 FROM class_assignments a WHERE a.class_id = c.id AND a.teacher_id = tid))
  )
$$;
GRANT EXECUTE ON FUNCTION public.is_my_child(uuid), public.parent_has_class(uuid), public.parent_has_teacher(uuid) TO authenticated;

-- ---------- RLS ----------
ALTER TABLE parent_students ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_students FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parent_students TO authenticated;

DROP POLICY IF EXISTS admin_all ON parent_students;
CREATE POLICY admin_all ON parent_students FOR ALL TO authenticated
  USING (my_role() = 'admin') WITH CHECK (my_role() = 'admin');

DROP POLICY IF EXISTS parent_own_links ON parent_students;
CREATE POLICY parent_own_links ON parent_students FOR SELECT TO authenticated
  USING (my_role() = 'parent' AND parent_id = (SELECT id FROM public.my_profile() WHERE role = 'parent'));

DROP POLICY IF EXISTS parent_children_read ON students;
CREATE POLICY parent_children_read ON students FOR SELECT TO authenticated
  USING (my_role() = 'parent' AND is_my_child(id));

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['marks','attendance','report_remarks','fees','payments'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS parent_children_read ON public.%I', t);
    EXECUTE format('CREATE POLICY parent_children_read ON public.%I FOR SELECT TO authenticated USING (my_role() = ''parent'' AND is_my_child(student_id))', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS parent_class_read ON materials;
CREATE POLICY parent_class_read ON materials FOR SELECT TO authenticated
  USING (my_role() = 'parent' AND parent_has_class(class_id));

DROP POLICY IF EXISTS parent_class_read ON announcements;
CREATE POLICY parent_class_read ON announcements FOR SELECT TO authenticated
  USING (my_role() = 'parent' AND (class_id IS NULL OR parent_has_class(class_id)));

DROP POLICY IF EXISTS parent_read ON class_schedule;
CREATE POLICY parent_read ON class_schedule FOR SELECT TO authenticated
  USING (my_role() = 'parent' AND parent_has_class(class_id));

DROP POLICY IF EXISTS parent_read ON teachers;
CREATE POLICY parent_read ON teachers FOR SELECT TO authenticated
  USING (my_role() = 'parent' AND parent_has_teacher(id));
