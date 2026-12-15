-- The grade entry screen now lists the courses managed under Admin > Courses.
-- Add the previously built-in subjects so they stay available (safe to run more than once).
INSERT INTO courses (name)
SELECT s FROM unnest(ARRAY['Mathematics','English','Science','Social Studies','Amharic','HPE','Art']) AS s
WHERE NOT EXISTS (SELECT 1 FROM courses c WHERE lower(btrim(c.name)) = lower(s));
