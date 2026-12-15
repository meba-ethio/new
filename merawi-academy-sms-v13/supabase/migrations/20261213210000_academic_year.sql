-- Academic year on marks, report remarks and attendance, so a new year never overwrites an old one.
-- Existing rows are assigned to the year in School Settings (or 2019 E.C. if that is empty).
-- If your existing data belongs to another year, set School Settings > Academic year BEFORE running this.

UPDATE school_settings SET academic_year = '2019' WHERE id = 1 AND coalesce(btrim(academic_year), '') = '';

CREATE OR REPLACE FUNCTION current_academic_year() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT nullif(btrim(academic_year), '') FROM school_settings WHERE id = 1), '2019')
$$;
REVOKE ALL ON FUNCTION current_academic_year() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION current_academic_year() TO authenticated;

ALTER TABLE marks          ADD COLUMN IF NOT EXISTS academic_year text NOT NULL DEFAULT current_academic_year();
ALTER TABLE report_remarks ADD COLUMN IF NOT EXISTS academic_year text NOT NULL DEFAULT current_academic_year();
ALTER TABLE attendance     ADD COLUMN IF NOT EXISTS academic_year text NOT NULL DEFAULT current_academic_year();

ALTER TABLE marks DROP CONSTRAINT IF EXISTS marks_student_id_subject_term_key;
ALTER TABLE marks DROP CONSTRAINT IF EXISTS marks_student_subject_term_year_key;
ALTER TABLE marks ADD CONSTRAINT marks_student_subject_term_year_key UNIQUE (student_id, subject, term, academic_year);

ALTER TABLE report_remarks DROP CONSTRAINT IF EXISTS report_remarks_student_id_term_key;
ALTER TABLE report_remarks DROP CONSTRAINT IF EXISTS report_remarks_student_term_year_key;
ALTER TABLE report_remarks ADD CONSTRAINT report_remarks_student_term_year_key UNIQUE (student_id, term, academic_year);
