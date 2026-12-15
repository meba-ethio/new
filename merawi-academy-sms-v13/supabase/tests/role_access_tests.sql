-- Role access test. Run in the Supabase SQL editor (as postgres). Everything is rolled back at the end.
-- Prints "ALL ROLE TESTS PASSED" or raises an exception naming the failing check.
-- NOTE: fixture inserts assume the default columns of this project's tables; adjust if you added NOT NULL columns.
BEGIN;

CREATE TEMP TABLE _t (kind text, id uuid, email text);
GRANT ALL ON _t TO authenticated, anon;

DO $$
DECLARE s1 uuid; s2 uuid; p uuid; st uuid; tc uuid;
BEGIN
  INSERT INTO students (full_name, gender, grade, section) VALUES ('RLS Test Child', 'M', 1, 'A') RETURNING id INTO s1;
  INSERT INTO students (full_name, gender, grade, section) VALUES ('RLS Test Other', 'F', 1, 'A') RETURNING id INTO s2;
  INSERT INTO marks (student_id, subject, term, score) VALUES (s1, 'Mathematics', 'Term 1', 80), (s2, 'Mathematics', 'Term 1', 70);

  INSERT INTO app_users (full_name, email, role) VALUES ('RLS Parent', 'rls-parent@example.invalid', 'parent') RETURNING id INTO p;
  INSERT INTO app_users (full_name, email, role, student_id) VALUES ('RLS Student', 'rls-student@example.invalid', 'student', s1) RETURNING id INTO st;
  INSERT INTO parent_students (parent_id, student_id) VALUES (p, s1);

  INSERT INTO auth.users (id, email, email_confirmed_at, aud, role) VALUES
    (p, 'rls-parent@example.invalid', now(), 'authenticated', 'authenticated'),
    (st, 'rls-student@example.invalid', now(), 'authenticated', 'authenticated');
  INSERT INTO _t VALUES ('parent', p, 'rls-parent@example.invalid'), ('student', st, 'rls-student@example.invalid'),
                        ('child', s1, null), ('other', s2, null);
END $$;

CREATE OR REPLACE FUNCTION pg_temp.act_as(who text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE u _t;
BEGIN
  SELECT * INTO u FROM _t WHERE kind = who;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u.id, 'email', u.email, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', u.id::text, true);
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.act_as(text) TO authenticated;

UPDATE students SET photo_path = full_name || '.jpg' WHERE full_name LIKE 'RLS Test%';
INSERT INTO storage.objects (bucket_id, name) VALUES ('student-photos','RLS Test Child.jpg'), ('student-photos','RLS Test Other.jpg');

-- ---------- parent ----------
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('parent');
DO $$
DECLARE n int; other uuid; ok boolean;
BEGIN
  SELECT id INTO other FROM _t WHERE kind = 'other';
  SELECT count(*) INTO n FROM students;               IF n <> 1 THEN RAISE EXCEPTION 'parent must see exactly 1 student, saw %', n; END IF;
  SELECT count(*) INTO n FROM marks;                  IF n <> 1 THEN RAISE EXCEPTION 'parent must see exactly 1 mark, saw %', n; END IF;
  SELECT count(*) INTO n FROM marks WHERE student_id = other; IF n <> 0 THEN RAISE EXCEPTION 'parent can see another child''s marks'; END IF;
  SELECT count(*) INTO n FROM payroll;                IF n <> 0 THEN RAISE EXCEPTION 'parent can read payroll'; END IF;
  SELECT count(*) INTO n FROM audit_log;              IF n <> 0 THEN RAISE EXCEPTION 'parent can read the audit log'; END IF;
  UPDATE app_users SET role = 'admin' WHERE lower(email) = 'rls-parent@example.invalid';
  GET DIAGNOSTICS n = ROW_COUNT;                      IF n <> 0 THEN RAISE EXCEPTION 'parent could change own role'; END IF;
  ok := false; BEGIN INSERT INTO students (full_name, gender, grade, section) VALUES ('x', 'M', 1, 'A'); EXCEPTION WHEN OTHERS THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'parent could insert a student'; END IF;
  ok := false; BEGIN PERFORM notify_admins('x', 'x', 'x'); EXCEPTION WHEN OTHERS THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'parent could call notify_admins()'; END IF;
  ok := false; BEGIN PERFORM review_payment_submission(gen_random_uuid(), true, null); EXCEPTION WHEN OTHERS THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'parent could verify payments'; END IF;
END $$;
DO $$
DECLARE n int; ok boolean := false;
BEGIN
  SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'student-photos';
  IF n <> 1 THEN RAISE EXCEPTION 'parent must see exactly 1 photo, saw %', n; END IF;
  BEGIN INSERT INTO storage.objects (bucket_id, name) VALUES ('student-photos','x.jpg'); EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'parent could upload a student photo'; END IF;
END $$;
RESET ROLE;

-- ---------- student ----------
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('student');
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM students;  IF n <> 1 THEN RAISE EXCEPTION 'student must see only themselves, saw %', n; END IF;
  SELECT count(*) INTO n FROM marks;     IF n <> 1 THEN RAISE EXCEPTION 'student must see only own marks, saw %', n; END IF;
  SELECT count(*) INTO n FROM parent_students; IF n <> 0 THEN RAISE EXCEPTION 'student can read parent links'; END IF;
END $$;
DO $$
DECLARE n int; ok boolean := false;
BEGIN
  SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'student-photos';
  IF n <> 1 THEN RAISE EXCEPTION 'student must see exactly 1 photo, saw %', n; END IF;
  BEGIN INSERT INTO storage.objects (bucket_id, name) VALUES ('student-photos','x.jpg'); EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'student could upload a student photo'; END IF;
END $$;
RESET ROLE;

-- ---------- signed out ----------
SET LOCAL ROLE anon;
DO $$
DECLARE ok boolean := false; n int;
BEGIN
  BEGIN SELECT count(*) INTO n FROM students; EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'anon can read students'; END IF;
END $$;
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'ALL ROLE TESTS PASSED'; END $$;
ROLLBACK;
