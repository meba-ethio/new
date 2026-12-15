/*
# Payment verification, receipts, notifications

1. payment_submissions
   Parent/student submits proof of a payment (bank / mobile money / cash deposit, reference no., optional proof file).
   status: pending -> approved | rejected. Only an admin can review (via review_payment_submission()).
   Approval atomically creates the official `payments` row (with receipt_no) and links it.

2. notifications
   In-app notifications per login (app_users.id). Users read/mark-read only their own.
   Created automatically by triggers/functions:
   - admins: a new payment proof was submitted
   - parent/student: proof approved (with receipt no.) or rejected (with reason)
   - parent/student: a payment was recorded by the office, a new fee was billed, child marked absent

3. Storage bucket `payment-proofs` (private). Files live under <auth uid>/..., owner + admin can read.
*/

-- ---------- helpers ----------
CREATE OR REPLACE FUNCTION public.my_user_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT id FROM public.my_profile() $$;
GRANT EXECUTE ON FUNCTION public.my_user_id() TO authenticated;

-- ---------- tables ----------
CREATE TABLE IF NOT EXISTS payment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  fee_id uuid REFERENCES fees(id) ON DELETE SET NULL,
  submitted_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  method text NOT NULL DEFAULT 'bank',
  reference_no text NOT NULL,
  paid_on date NOT NULL DEFAULT current_date,
  proof_path text,
  note text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  review_note text,
  reviewed_at timestamptz,
  payment_id uuid REFERENCES payments(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payment_submissions_student_idx ON payment_submissions(student_id);
CREATE INDEX IF NOT EXISTS payment_submissions_status_idx ON payment_submissions(status);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'info',
  title text NOT NULL,
  body text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id, read, created_at DESC);

-- ---------- notification helpers ----------
CREATE OR REPLACE FUNCTION public.notify_student_circle(sid uuid, k text, t text, b text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notifications (user_id, kind, title, body)
  SELECT DISTINCT u.id, k, t, b FROM app_users u
  WHERE u.active AND (
    (u.role = 'student' AND u.student_id = sid)
    OR (u.role = 'parent' AND EXISTS (SELECT 1 FROM parent_students ps WHERE ps.parent_id = u.id AND ps.student_id = sid))
  )
$$;

CREATE OR REPLACE FUNCTION public.notify_admins(k text, t text, b text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notifications (user_id, kind, title, body)
  SELECT id, k, t, b FROM app_users WHERE role = 'admin' AND active
$$;

-- ---------- triggers ----------
CREATE OR REPLACE FUNCTION public.trg_payment_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nm text;
BEGIN
  IF coalesce(current_setting('app.skip_pay_notify', true), '') = '1' THEN RETURN NEW; END IF;
  SELECT full_name INTO nm FROM students WHERE id = NEW.student_id;
  PERFORM notify_student_circle(NEW.student_id, 'payment', 'Payment received',
    format('%s paid for %s on %s. Receipt no. %s.', to_char(NEW.amount, 'FM999,999,990.00'), nm, NEW.paid_at, NEW.receipt_no));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS payment_notify ON payments;
CREATE TRIGGER payment_notify AFTER INSERT ON payments FOR EACH ROW EXECUTE FUNCTION public.trg_payment_notify();

CREATE OR REPLACE FUNCTION public.trg_fee_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nm text;
BEGIN
  SELECT full_name INTO nm FROM students WHERE id = NEW.student_id;
  PERFORM notify_student_circle(NEW.student_id, 'fee', 'New fee billed',
    format('%s: %s%s for %s.', NEW.title, to_char(NEW.amount, 'FM999,999,990.00'),
      CASE WHEN NEW.due_date IS NOT NULL THEN ' (due ' || NEW.due_date || ')' ELSE '' END, nm));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS fee_notify ON fees;
CREATE TRIGGER fee_notify AFTER INSERT ON fees FOR EACH ROW EXECUTE FUNCTION public.trg_fee_notify();

CREATE OR REPLACE FUNCTION public.trg_absent_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nm text;
BEGIN
  IF NEW.status = 'absent' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'absent') THEN
    SELECT full_name INTO nm FROM students WHERE id = NEW.student_id;
    PERFORM notify_student_circle(NEW.student_id, 'attendance', 'Absence recorded',
      format('%s was marked absent on %s.', nm, NEW.date));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS absent_notify ON attendance;
CREATE TRIGGER absent_notify AFTER INSERT OR UPDATE OF status ON attendance FOR EACH ROW EXECUTE FUNCTION public.trg_absent_notify();

CREATE OR REPLACE FUNCTION public.trg_submission_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nm text;
BEGIN
  SELECT full_name INTO nm FROM students WHERE id = NEW.student_id;
  PERFORM notify_admins('verification', 'Payment proof awaiting verification',
    format('%s submitted %s (ref %s) for %s.', coalesce(NEW.method, 'payment'), to_char(NEW.amount, 'FM999,999,990.00'), NEW.reference_no, nm));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS submission_notify ON payment_submissions;
CREATE TRIGGER submission_notify AFTER INSERT ON payment_submissions FOR EACH ROW EXECUTE FUNCTION public.trg_submission_notify();

-- ---------- admin review (atomic) ----------
CREATE OR REPLACE FUNCTION public.review_payment_submission(sub_id uuid, approve boolean, note text DEFAULT NULL)
RETURNS payment_submissions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s payment_submissions; p payments; nm text;
BEGIN
  IF my_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Only an administrator can verify payments'; END IF;
  SELECT * INTO s FROM payment_submissions WHERE id = sub_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submission not found'; END IF;
  IF s.status <> 'pending' THEN RAISE EXCEPTION 'This submission was already reviewed'; END IF;
  SELECT full_name INTO nm FROM students WHERE id = s.student_id;

  IF approve THEN
    PERFORM set_config('app.skip_pay_notify', '1', true);
    INSERT INTO payments (student_id, fee_id, amount, method, paid_at, note)
    VALUES (s.student_id, s.fee_id, s.amount, s.method, s.paid_on, 'Verified online submission, ref ' || s.reference_no)
    RETURNING * INTO p;
    PERFORM set_config('app.skip_pay_notify', '0', true);
    UPDATE payment_submissions SET status = 'approved', review_note = note, reviewed_at = now(), payment_id = p.id
      WHERE id = sub_id RETURNING * INTO s;
    PERFORM notify_student_circle(s.student_id, 'payment', 'Payment verified',
      format('Your payment of %s for %s was verified. Receipt no. %s is ready under Fees & Payments.',
        to_char(s.amount, 'FM999,999,990.00'), nm, p.receipt_no));
  ELSE
    UPDATE payment_submissions SET status = 'rejected', review_note = note, reviewed_at = now()
      WHERE id = sub_id RETURNING * INTO s;
    PERFORM notify_student_circle(s.student_id, 'payment', 'Payment proof rejected',
      format('Your payment proof of %s (ref %s) for %s could not be verified.%s',
        to_char(s.amount, 'FM999,999,990.00'), s.reference_no, nm,
        CASE WHEN note IS NOT NULL AND note <> '' THEN ' Reason: ' || note ELSE '' END));
  END IF;
  RETURN s;
END $$;
GRANT EXECUTE ON FUNCTION public.review_payment_submission(uuid, boolean, text) TO authenticated;

-- ---------- RLS ----------
ALTER TABLE payment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON payment_submissions, notifications FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON payment_submissions, notifications TO authenticated;

DROP POLICY IF EXISTS admin_all ON payment_submissions;
CREATE POLICY admin_all ON payment_submissions FOR ALL TO authenticated
  USING (my_role() = 'admin') WITH CHECK (my_role() = 'admin');

DROP POLICY IF EXISTS parent_read ON payment_submissions;
CREATE POLICY parent_read ON payment_submissions FOR SELECT TO authenticated
  USING (my_role() = 'parent' AND is_my_child(student_id));
DROP POLICY IF EXISTS student_read ON payment_submissions;
CREATE POLICY student_read ON payment_submissions FOR SELECT TO authenticated
  USING (my_role() = 'student' AND student_id = my_student_id());

-- parents/students may only create PENDING submissions for their own child/self; they can never review or edit.
DROP POLICY IF EXISTS parent_insert ON payment_submissions;
CREATE POLICY parent_insert ON payment_submissions FOR INSERT TO authenticated
  WITH CHECK (my_role() = 'parent' AND is_my_child(student_id) AND status = 'pending'
              AND submitted_by = my_user_id() AND payment_id IS NULL AND reviewed_at IS NULL);
DROP POLICY IF EXISTS student_insert ON payment_submissions;
CREATE POLICY student_insert ON payment_submissions FOR INSERT TO authenticated
  WITH CHECK (my_role() = 'student' AND student_id = my_student_id() AND status = 'pending'
              AND submitted_by = my_user_id() AND payment_id IS NULL AND reviewed_at IS NULL);

DROP POLICY IF EXISTS admin_all ON notifications;
CREATE POLICY admin_all ON notifications FOR ALL TO authenticated
  USING (my_role() = 'admin') WITH CHECK (my_role() = 'admin');
DROP POLICY IF EXISTS own_read ON notifications;
CREATE POLICY own_read ON notifications FOR SELECT TO authenticated USING (user_id = my_user_id());
DROP POLICY IF EXISTS own_mark_read ON notifications;
CREATE POLICY own_mark_read ON notifications FOR UPDATE TO authenticated
  USING (user_id = my_user_id()) WITH CHECK (user_id = my_user_id());
DROP POLICY IF EXISTS own_delete ON notifications;
CREATE POLICY own_delete ON notifications FOR DELETE TO authenticated USING (user_id = my_user_id());

-- ---------- storage for proof files ----------
INSERT INTO storage.buckets (id, name, public) VALUES ('payment-proofs', 'payment-proofs', false)
  ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS "proofs_upload" ON storage.objects;
CREATE POLICY "proofs_upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'payment-proofs' AND my_role() IN ('admin','parent','student')
              AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "proofs_read" ON storage.objects;
CREATE POLICY "proofs_read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'payment-proofs' AND (my_role() = 'admin' OR (storage.foldername(name))[1] = auth.uid()::text));
