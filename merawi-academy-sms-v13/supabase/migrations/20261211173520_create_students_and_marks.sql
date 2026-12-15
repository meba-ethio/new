/*
# Student Management System — students and marks tables

1. New Tables
- `students`
  - `id` (uuid, primary key)
  - `full_name` (text, not null)
  - `gender` (text, not null, 'M' or 'F')
  - `grade` (integer, not null, 1-8)
  - `section` (text, default 'A')
  - `date_of_birth` (date, nullable)
  - `guardian_name` (text, nullable)
  - `guardian_phone` (text, nullable)
  - `address` (text, nullable)
  - `status` (text, not null, default 'active')
  - `created_at` (timestamp)
- `marks`
  - `id` (uuid, primary key)
  - `student_id` (uuid, foreign key to students, cascade delete)
  - `subject` (text, not null)
  - `term` (text, not null, e.g. 'Term 1')
  - `score` (numeric, not null, 0-100)
  - `created_at` (timestamp)

2. Security
- Enable RLS on both tables.
- Grant CRUD to anon + authenticated (single-tenant app, no sign-in).
- Policies allow anon + authenticated CRUD because this is a shared school record system.

3. Notes
- Deleting a student removes their marks automatically (cascade).
- Index on marks(student_id) for fast lookups.
*/

CREATE TABLE IF NOT EXISTS students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  gender text NOT NULL CHECK (gender IN ('M', 'F')),
  grade integer NOT NULL CHECK (grade >= 1 AND grade <= 8),
  section text NOT NULL DEFAULT 'A',
  date_of_birth date,
  guardian_name text,
  guardian_phone text,
  address text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'transferred', 'graduated')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject text NOT NULL,
  term text NOT NULL,
  score numeric(5,2) NOT NULL CHECK (score >= 0 AND score <= 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, subject, term)
);

CREATE INDEX IF NOT EXISTS marks_student_id_idx ON marks(student_id);

ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE marks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON students TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON marks TO anon, authenticated;

DROP POLICY IF EXISTS "students_select" ON students;
CREATE POLICY "students_select" ON students FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "students_insert" ON students;
CREATE POLICY "students_insert" ON students FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "students_update" ON students;
CREATE POLICY "students_update" ON students FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "students_delete" ON students;
CREATE POLICY "students_delete" ON students FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "marks_select" ON marks;
CREATE POLICY "marks_select" ON marks FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "marks_insert" ON marks;
CREATE POLICY "marks_insert" ON marks FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "marks_update" ON marks;
CREATE POLICY "marks_update" ON marks FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "marks_delete" ON marks;
CREATE POLICY "marks_delete" ON marks FOR DELETE
TO anon, authenticated USING (true);
