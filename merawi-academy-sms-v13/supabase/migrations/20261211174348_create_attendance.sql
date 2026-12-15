/*
# Create attendance table

1. New Tables
- `attendance`
  - `id` (uuid, primary key)
  - `student_id` (uuid, foreign key to students, cascade delete)
  - `date` (date, not null) — the school day being recorded
  - `status` (text, not null: 'present', 'absent', or 'late')
  - `created_at` (timestamp)
  - unique constraint on (student_id, date) so re-marking a day updates instead of duplicating

2. Security
- Enable RLS on `attendance`.
- Grant CRUD to anon + authenticated (single-tenant app, no sign-in), matching the students and marks tables.

3. Notes
- Deleting a student removes their attendance records automatically (cascade).
- Index on attendance(date) for fast per-day lookups.
*/

CREATE TABLE IF NOT EXISTS attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  date date NOT NULL,
  status text NOT NULL CHECK (status IN ('present', 'absent', 'late')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, date)
);

CREATE INDEX IF NOT EXISTS attendance_date_idx ON attendance(date);

ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON attendance TO anon, authenticated;

DROP POLICY IF EXISTS "attendance_select" ON attendance;
CREATE POLICY "attendance_select" ON attendance FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "attendance_insert" ON attendance;
CREATE POLICY "attendance_insert" ON attendance FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "attendance_update" ON attendance;
CREATE POLICY "attendance_update" ON attendance FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "attendance_delete" ON attendance;
CREATE POLICY "attendance_delete" ON attendance FOR DELETE
TO anon, authenticated USING (true);
