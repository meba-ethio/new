/*
# Payment period: which month and academic year a payment is for
- payment_submissions / payments get paid_for_month and academic_year.
- When the administrator verifies a submission, a payments row is created (so it shows in Admin > Payments
  and in the "Fees collected" total) and the parent / student gets a notification that names the student,
  amount, the month and academic year it was paid for, and the date it was paid.
*/
ALTER TABLE payment_submissions ADD COLUMN IF NOT EXISTS paid_for_month text;
ALTER TABLE payment_submissions ADD COLUMN IF NOT EXISTS academic_year text NOT NULL DEFAULT current_academic_year();
ALTER TABLE payments ADD COLUMN IF NOT EXISTS paid_for_month text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS academic_year text NOT NULL DEFAULT current_academic_year();

-- "Payment received" for payments the office records directly
CREATE OR REPLACE FUNCTION public.trg_payment_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nm text;
BEGIN
  IF coalesce(current_setting('app.skip_pay_notify', true), '') = '1' THEN RETURN NEW; END IF;
  SELECT full_name INTO nm FROM students WHERE id = NEW.student_id;
  PERFORM notify_student_circle(NEW.student_id, 'payment', 'Payment received',
    format('%s paid %s%s on %s. Receipt no. %s.', nm, to_char(NEW.amount, 'FM999,999,990.00'),
      CASE WHEN NEW.paid_for_month IS NOT NULL THEN ' for ' || NEW.paid_for_month || ' (academic year ' || NEW.academic_year || ')' ELSE '' END,
      to_char(NEW.paid_at, 'DD Mon YYYY'), NEW.receipt_no));
  RETURN NEW;
END $$;

-- administrators are told which month / year a new proof is for
CREATE OR REPLACE FUNCTION public.trg_submission_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nm text;
BEGIN
  SELECT full_name INTO nm FROM students WHERE id = NEW.student_id;
  PERFORM notify_admins('verification', 'Payment proof awaiting verification',
    format('%s submitted %s (ref %s) for %s%s.', coalesce(NEW.method, 'payment'), to_char(NEW.amount, 'FM999,999,990.00'), NEW.reference_no, nm,
      CASE WHEN NEW.paid_for_month IS NOT NULL THEN ', ' || NEW.paid_for_month || ' ' || NEW.academic_year ELSE '' END));
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.review_payment_submission(sub_id uuid, approve boolean, note text DEFAULT NULL)
RETURNS payment_submissions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s payment_submissions; p payments; nm text; period text;
BEGIN
  IF my_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Only an administrator can verify payments'; END IF;
  SELECT * INTO s FROM payment_submissions WHERE id = sub_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submission not found'; END IF;
  IF s.status <> 'pending' THEN RAISE EXCEPTION 'This submission was already reviewed'; END IF;
  SELECT full_name INTO nm FROM students WHERE id = s.student_id;
  period := CASE WHEN s.paid_for_month IS NOT NULL THEN ' for ' || s.paid_for_month || ' (academic year ' || s.academic_year || ')' ELSE '' END;

  IF approve THEN
    PERFORM set_config('app.skip_pay_notify', '1', true);
    INSERT INTO payments (student_id, fee_id, amount, method, paid_at, note, paid_for_month, academic_year)
    VALUES (s.student_id, s.fee_id, s.amount, s.method, s.paid_on, 'Verified online submission, ref ' || s.reference_no, s.paid_for_month, s.academic_year)
    RETURNING * INTO p;
    PERFORM set_config('app.skip_pay_notify', '0', true);
    UPDATE payment_submissions SET status = 'approved', review_note = note, reviewed_at = now(), payment_id = p.id
      WHERE id = sub_id RETURNING * INTO s;
    PERFORM notify_student_circle(s.student_id, 'payment', 'Payment verified',
      format('%s paid %s%s on %s. Your payment was verified. Receipt no. %s is ready under Fees & Payments.',
        nm, to_char(s.amount, 'FM999,999,990.00'), period, to_char(s.paid_on, 'DD Mon YYYY'), p.receipt_no));
  ELSE
    UPDATE payment_submissions SET status = 'rejected', review_note = note, reviewed_at = now()
      WHERE id = sub_id RETURNING * INTO s;
    PERFORM notify_student_circle(s.student_id, 'payment', 'Payment proof rejected',
      format('Your payment proof of %s%s (ref %s) for %s could not be verified.%s',
        to_char(s.amount, 'FM999,999,990.00'), period, s.reference_no, nm,
        CASE WHEN note IS NOT NULL AND note <> '' THEN ' Reason: ' || note ELSE '' END));
  END IF;
  RETURN s;
END $$;
GRANT EXECUTE ON FUNCTION public.review_payment_submission(uuid, boolean, text) TO authenticated;
