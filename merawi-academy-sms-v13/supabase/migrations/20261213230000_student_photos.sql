-- Student photos: a private bucket. Only admins write; a photo is readable by whoever may see that student.
ALTER TABLE students ADD COLUMN IF NOT EXISTS photo_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('student-photos', 'student-photos', false, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "student_photos_admin" ON storage.objects;
CREATE POLICY "student_photos_admin" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'student-photos' AND my_role() = 'admin')
  WITH CHECK (bucket_id = 'student-photos' AND my_role() = 'admin');

-- row-level security on students applies inside this subquery
DROP POLICY IF EXISTS "student_photos_read" ON storage.objects;
CREATE POLICY "student_photos_read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'student-photos'
         AND EXISTS (SELECT 1 FROM public.students s WHERE s.photo_path = objects.name));
