/*
# Audit log + client error log (admin only)

1. audit_log  - append-only record of who changed what, when.
   - Filled automatically by a trigger on every business table (INSERT / UPDATE / DELETE).
   - UPDATE rows store only the changed columns (old -> new).
   - Nobody (not even admins) can UPDATE or DELETE audit rows; only admins can read them.
   - log_event() lets the app record sign-ins and exports.
2. client_errors - unexpected errors caught in the browser (error boundary, unhandled rejections).
   - Any signed-in user's app can report via log_client_error() (rate-limited, size-capped).
   - Only admins can read, mark resolved, or delete.
*/

CREATE TABLE IF NOT EXISTS audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid,
  actor_name text,
  actor_email text,
  actor_role text,
  action text NOT NULL,               -- INSERT | UPDATE | DELETE | LOGIN | EXPORT ...
  table_name text,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  detail text
);
CREATE INDEX IF NOT EXISTS audit_log_created_idx ON audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_table_idx ON audit_log(table_name, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_actor_idx ON audit_log(actor_id, created_at DESC);

CREATE TABLE IF NOT EXISTS client_errors (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid,
  user_email text,
  user_role text,
  message text NOT NULL,
  stack text,
  context text,
  url text,
  resolved boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS client_errors_created_idx ON client_errors(created_at DESC);

-- ---------- audit trigger ----------
CREATE OR REPLACE FUNCTION public.audit_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  p app_users;
  o jsonb; n jsonb; d_old jsonb := '{}'; d_new jsonb := '{}'; k text; rid text;
BEGIN
  SELECT * INTO p FROM my_profile();   -- NULL fields when run from SQL editor / service role

  IF TG_OP = 'INSERT' THEN
    n := to_jsonb(NEW); rid := n ->> 'id';
  ELSIF TG_OP = 'DELETE' THEN
    o := to_jsonb(OLD); rid := o ->> 'id';
  ELSE
    o := to_jsonb(OLD); n := to_jsonb(NEW); rid := n ->> 'id';
    FOR k IN SELECT jsonb_object_keys(n) LOOP
      IF k <> 'created_at' AND (o -> k) IS DISTINCT FROM (n -> k) THEN
        d_old := d_old || jsonb_build_object(k, o -> k);
        d_new := d_new || jsonb_build_object(k, n -> k);
      END IF;
    END LOOP;
    IF d_new = '{}'::jsonb THEN RETURN NEW; END IF;   -- nothing meaningful changed
    o := d_old; n := d_new;
  END IF;

  INSERT INTO audit_log (actor_id, actor_name, actor_email, actor_role, action, table_name, record_id, old_data, new_data)
  VALUES (p.id, coalesce(p.full_name, 'system'), coalesce(p.email, auth.jwt() ->> 'email'), p.role, TG_OP, TG_TABLE_NAME, rid, o, n);

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['students','marks','attendance','report_remarks','departments','teachers','classes','courses',
      'class_assignments','class_schedule','app_users','school_settings','materials','announcements','fees','payments',
      'payment_submissions','parent_students','transport_routes','student_transport','staff_members','payroll'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS audit_%1$s ON public.%1$I', t);
      EXECUTE format('CREATE TRIGGER audit_%1$s AFTER INSERT OR UPDATE OR DELETE ON public.%1$I FOR EACH ROW EXECUTE FUNCTION public.audit_trigger()', t);
    END IF;
  END LOOP;
END $$;

-- ---------- app-level events ----------
CREATE OR REPLACE FUNCTION public.log_event(evt text, info text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p app_users;
BEGIN
  IF evt NOT IN ('LOGIN','LOGOUT','EXPORT','PRINT') THEN RAISE EXCEPTION 'Unknown event'; END IF;
  SELECT * INTO p FROM my_profile();
  IF p.id IS NULL THEN RETURN; END IF;
  INSERT INTO audit_log (actor_id, actor_name, actor_email, actor_role, action, detail)
  VALUES (p.id, p.full_name, p.email, p.role, evt, left(info, 500));
END $$;
GRANT EXECUTE ON FUNCTION public.log_event(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.log_client_error(msg text, stack_trace text DEFAULT NULL, ctx text DEFAULT NULL, page text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p app_users;
BEGIN
  SELECT * INTO p FROM my_profile();
  IF p.id IS NULL THEN RETURN; END IF;
  -- simple rate limit: max 20 reports per user per minute
  IF (SELECT count(*) FROM client_errors WHERE user_id = p.id AND created_at > now() - interval '1 minute') >= 20 THEN RETURN; END IF;
  INSERT INTO client_errors (user_id, user_email, user_role, message, stack, context, url)
  VALUES (p.id, p.email, p.role, left(coalesce(msg, 'Unknown error'), 1000), left(stack_trace, 4000), left(ctx, 300), left(page, 300));
END $$;
GRANT EXECUTE ON FUNCTION public.log_client_error(text, text, text, text) TO authenticated;

-- ---------- RLS ----------
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_errors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON audit_log, client_errors FROM anon, authenticated;
GRANT SELECT ON audit_log TO authenticated;                       -- append-only: no UPDATE / DELETE / INSERT for anyone via the API
GRANT SELECT, UPDATE, DELETE ON client_errors TO authenticated;

DROP POLICY IF EXISTS admin_read ON audit_log;
CREATE POLICY admin_read ON audit_log FOR SELECT TO authenticated USING (my_role() = 'admin');

DROP POLICY IF EXISTS admin_all ON client_errors;
CREATE POLICY admin_all ON client_errors FOR ALL TO authenticated USING (my_role() = 'admin') WITH CHECK (my_role() = 'admin');
