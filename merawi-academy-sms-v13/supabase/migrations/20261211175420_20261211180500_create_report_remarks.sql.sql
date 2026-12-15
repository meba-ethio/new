/*
# Create report_remarks table

1. New Tables
- `report_remarks`
  - `id` (uuid, primary key)
  - `student_id` (uuid, foreign key to students, cascade delete)
  - `term` (text, not null) — which term the remark applies to (e.g. 'Term 1')
  - `remark` (text, nullable) — teacher's custom end-of-term remark printed on the report card
  - `conduct` (text, nullable) — teacher's behavioral / conduct notes printed on the report card
  - `created_at` (timestamp)
  - unique constraint on (student_id, term) so re-saving a term's remark updates instead of duplicating

2. Security
- Enable RLS on `report_remarks`.
- Grant CRUD to anon + authenticated (single-tenant app, no sign-in), matching the students, marks and attendance tables.

3. Notes
- Deleting a student removes their remarks automatically (cascade).
- Both text fields are optional so a teacher can fill in only a remark, only conduct notes, or both.
*/

CREATE TABLE IF NOT EXISTS report_remarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  term text NOT NULL,
  remark text,
  conduct text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, term)
);

ALTER TABLE report_remarks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON report_remarks TO anon, authenticated;

DROP POLICY IF EXISTS "report_remarks_select" ON report_remarks;
CREATE POLICY "report_remarks_select" ON report_remarks FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "report_remarks_insert" ON report_remarks;
CREATE POLICY "report_remarks_insert" ON report_remarks FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "report_remarks_update" ON report_remarks;
CREATE POLICY "report_remarks_update" ON report_remarks FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "report_remarks_delete" ON report_remarks;
CREATE POLICY "report_remarks_delete" ON report_remarks FOR DELETE
TO anon, authenticated USING (true);
