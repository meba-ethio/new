-- School identity: MER'AWI ACADEMY
ALTER TABLE school_settings ALTER COLUMN school_name SET DEFAULT 'MER''AWI ACADEMY';
INSERT INTO school_settings (id, school_name) VALUES (1, 'MER''AWI ACADEMY') ON CONFLICT (id) DO NOTHING;
UPDATE school_settings SET school_name = 'MER''AWI ACADEMY' WHERE id = 1 AND school_name IN ('My School', '');
