/*
# Teachers see their own payroll
- staff_members.teacher_id links a staff / payroll record to a teacher (Admin -> Staff -> "Linked teacher").
- A teacher can READ only their own staff record and their own payslips (payroll rows). Nothing else, and never write.
- Notifications: the teacher is told when a payslip is prepared and when it is marked paid.
- payroll.month is now an Ethiopian month, stored "<year>-<month>" (e.g. 2019-04 = Tahsas 2019).
*/
ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS teacher_id uuid REFERENCES teachers(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS staff_members_teacher_uidx ON staff_members(teacher_id) WHERE teacher_id IS NOT NULL;

DROP POLICY IF EXISTS teacher_own_staff ON staff_members;
CREATE POLICY teacher_own_staff ON staff_members FOR SELECT TO authenticated
  USING (my_role() = 'teacher' AND teacher_id IS NOT NULL AND teacher_id = my_teacher_id());

DROP POLICY IF EXISTS teacher_own_payroll ON payroll;
CREATE POLICY teacher_own_payroll ON payroll FOR SELECT TO authenticated
  USING (my_role() = 'teacher' AND EXISTS (
    SELECT 1 FROM staff_members s WHERE s.id = payroll.staff_id AND s.teacher_id IS NOT NULL AND s.teacher_id = my_teacher_id()));

CREATE OR REPLACE FUNCTION public.trg_payroll_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tid uuid; label text; net text; t text; b text;
BEGIN
  SELECT teacher_id INTO tid FROM staff_members WHERE id = NEW.staff_id;
  IF tid IS NULL THEN RETURN NEW; END IF;
  label := CASE WHEN NEW.month ~ '^\d{4}-\d{1,2}$' AND split_part(NEW.month, '-', 2)::int BETWEEN 1 AND 13
    THEN (ARRAY['Meskerem','Tikimt','Hidar','Tahsas','Tir','Yekatit','Megabit','Miazia','Ginbot','Sene','Hamle','Nehase','Pagume'])[split_part(NEW.month, '-', 2)::int] || ' ' || split_part(NEW.month, '-', 1)
    ELSE NEW.month END;
  net := to_char(NEW.base_salary + NEW.allowances - NEW.deductions, 'FM999,999,990.00');
  IF NEW.paid AND (TG_OP = 'INSERT' OR NOT OLD.paid) THEN
    t := 'Salary paid'; b := format('Your salary for %s has been paid. Net pay: %s.', label, net);
  ELSIF TG_OP = 'INSERT' THEN
    t := 'Payslip ready'; b := format('Your payslip for %s is ready. Net pay: %s. See Payroll in your Teacher page.', label, net);
  ELSE
    RETURN NEW;
  END IF;
  INSERT INTO notifications (user_id, kind, title, body)
  SELECT u.id, 'payroll', t, b FROM app_users u WHERE u.active AND u.role = 'teacher' AND u.teacher_id = tid;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.trg_payroll_notify() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS payroll_notify ON payroll;
CREATE TRIGGER payroll_notify AFTER INSERT OR UPDATE OF paid ON payroll FOR EACH ROW EXECUTE FUNCTION public.trg_payroll_notify();
