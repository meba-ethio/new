/*
# Ethiopian calendar dates in notification messages
- eth_date(date) -> text, e.g. 2026-12-13 -> '4 Tahsas 2019'.
- Payment, fee and absence notifications now show the Ethiopian date.
*/
CREATE OR REPLACE FUNCTION public.eth_date(d date) RETURNS text
LANGUAGE sql STABLE AS $$
  WITH j AS (SELECT to_char(d, 'J')::int - 1723856 AS n),
       r AS (SELECT n, n % 1461 AS r FROM j),
       c AS (SELECT n, r, (r % 365) + 365 * (r / 1460) AS dd FROM r)
  SELECT ((dd % 30) + 1)::text || ' '
      || (ARRAY['Meskerem','Tikimt','Hidar','Tahsas','Tir','Yekatit','Megabit','Miazia','Ginbot','Sene','Hamle','Nehase','Pagume'])[(dd / 30) + 1]
      || ' ' || (4 * (n / 1461) + r / 365 - r / 1460)::text
  FROM c
$$;
GRANT EXECUTE ON FUNCTION public.eth_date(date) TO authenticated;

CREATE OR REPLACE FUNCTION public.trg_payment_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nm text;
BEGIN
  IF coalesce(current_setting('app.skip_pay_notify', true), '') = '1' THEN RETURN NEW; END IF;
  SELECT full_name INTO nm FROM students WHERE id = NEW.student_id;
  PERFORM notify_student_circle(NEW.student_id, 'payment', 'Payment received',
    format('%s paid %s%s on %s. Receipt no. %s.', nm, to_char(NEW.amount, 'FM999,999,990.00'),
      CASE WHEN NEW.paid_for_month IS NOT NULL THEN ' for ' || NEW.paid_for_month || ' (academic year ' || NEW.academic_year || ')' ELSE '' END,
      eth_date(NEW.paid_at), NEW.receipt_no));
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.trg_fee_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nm text;
BEGIN
  SELECT full_name INTO nm FROM students WHERE id = NEW.student_id;
  PERFORM notify_student_circle(NEW.student_id, 'fee', 'New fee billed',
    format('%s: %s%s for %s.', NEW.title, to_char(NEW.amount, 'FM999,999,990.00'),
      CASE WHEN NEW.due_date IS NOT NULL THEN ' (due ' || eth_date(NEW.due_date) || ')' ELSE '' END, nm));
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.trg_absent_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nm text;
BEGIN
  IF NEW.status = 'absent' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'absent') THEN
    SELECT full_name INTO nm FROM students WHERE id = NEW.student_id;
    PERFORM notify_student_circle(NEW.student_id, 'attendance', 'Absence recorded',
      format('%s was marked absent on %s.', nm, eth_date(NEW.date)));
  END IF;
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
        nm, to_char(s.amount, 'FM999,999,990.00'), period, eth_date(s.paid_on), p.receipt_no));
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
