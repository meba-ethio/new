// Supabase Edge Function: administrators create phone-number logins and reset passwords.
// Deploy:  supabase functions deploy admin-users
// (SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided automatically.)
import { createClient } from 'npm:@supabase/supabase-js@2';

const DOMAIN = 'merawi-phone.example.com';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function normalizePhone(raw: string): string | null {
  const d = String(raw ?? '').replace(/\D/g, '');
  if (d.startsWith('251') && d.length === 12) return d;
  if (d.length === 10 && d.startsWith('0')) return '251' + d.slice(1);
  if (d.length === 9) return '251' + d;
  if (d.length >= 8 && d.length <= 15) return d;
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: prof } = await caller.rpc('my_profile');
  const me = Array.isArray(prof) ? prof[0] : null;
  if (!me || me.role !== 'admin') return json({ error: 'Only administrators can do this.' }, 403);

  const actor = { actor_name: me.full_name, actor_email: me.email, actor_role: 'admin' };
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'Invalid request.' }, 400); }

  const authIdOf = async (email: string) => {
    const { data } = await db.rpc('auth_user_id_by_email', { p_email: email });
    return (data as string | null) ?? null;
  };

  // ---------------------------------------------------------------- reset password
  if (b.action === 'set_password') {
    const password = String(b.password ?? '');
    if (password.length < 6) return json({ error: 'The password must be at least 6 characters.' }, 400);
    const { data: u } = await db.from('app_users').select('id,email,full_name,active').eq('id', String(b.user_id)).maybeSingle();
    if (!u) return json({ error: 'User not found.' }, 404);
    const authId = await authIdOf(u.email);
    const res = authId
      ? await db.auth.admin.updateUserById(authId, { password, email_confirm: true })
      : await db.auth.admin.createUser({ email: u.email, password, email_confirm: true, user_metadata: { full_name: u.full_name } });
    if (res.error) return json({ error: res.error.message }, 400);
    await db.from('audit_log').insert({ ...actor, action: 'PASSWORD_RESET', detail: `Administrator set a new password for ${u.full_name}` }).then(() => {}, () => {});
    return json({ ok: true });
  }

  // ---------------------------------------------------------------- create login
  if (b.action === 'create') {
    const role = String(b.role);
    if (!['teacher', 'student', 'parent'].includes(role)) return json({ error: 'Role must be teacher, student or parent.' }, 400);
    const fullName = String(b.full_name ?? '').trim();
    if (!fullName) return json({ error: 'Full name is required.' }, 400);
    const phone = normalizePhone(String(b.phone ?? ''));
    if (!phone) return json({ error: 'Enter a valid phone number.' }, 400);
    const password = String(b.password ?? '');
    if (password.length < 6) return json({ error: 'The password must be at least 6 characters.' }, 400);
    const email = `${phone}@${DOMAIN}`;

    if ((await db.from('app_users').select('id').eq('email', email).maybeSingle()).data)
      return json({ error: 'A login with this phone number already exists.' }, 409);

    let teacherId: string | null = null, studentId: string | null = null, createdTeacher: string | null = null;
    const childIds = Array.isArray(b.child_ids) ? (b.child_ids as string[]) : [];

    if (role === 'teacher') {
      teacherId = (b.teacher_id as string) || null;
      if (teacherId) {
        if (!(await db.from('teachers').select('id').eq('id', teacherId).maybeSingle()).data) return json({ error: 'Teacher not found.' }, 404);
        if ((await db.from('app_users').select('id').eq('teacher_id', teacherId).maybeSingle()).data) return json({ error: 'This teacher already has a login.' }, 409);
      } else {
        const { data: t, error } = await db.from('teachers').insert({ full_name: fullName, phone: String(b.phone), status: 'active' }).select('id').single();
        if (error) return json({ error: error.message }, 400);
        teacherId = createdTeacher = t.id;
      }
    } else if (role === 'student') {
      studentId = (b.student_id as string) || null;
      if (!studentId) return json({ error: 'Choose the student.' }, 400);
      if (!(await db.from('students').select('id').eq('id', studentId).maybeSingle()).data) return json({ error: 'Student not found.' }, 404);
      if ((await db.from('app_users').select('id').eq('student_id', studentId).maybeSingle()).data) return json({ error: 'This student already has a login.' }, 409);
    } else {
      if (!childIds.length) return json({ error: 'Choose at least one child.' }, 400);
      const { data: kids } = await db.from('students').select('id').in('id', childIds);
      if ((kids?.length ?? 0) !== childIds.length) return json({ error: 'One of the selected children was not found.' }, 404);
    }

    const undo = async () => { if (createdTeacher) await db.from('teachers').delete().eq('id', createdTeacher); };

    // the sign-up guard only lets an e-mail in when it is already in app_users, so this row comes first
    const { data: row, error: e1 } = await db.from('app_users')
      .insert({ full_name: fullName, email, phone, role, active: true, teacher_id: teacherId, student_id: studentId })
      .select('id').single();
    if (e1) { await undo(); return json({ error: e1.message }, 400); }

    const existing = await authIdOf(email);
    const res = existing
      ? await db.auth.admin.updateUserById(existing, { password, email_confirm: true })
      : await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
    if (res.error) {
      await db.from('app_users').delete().eq('id', row.id);
      await undo();
      return json({ error: res.error.message }, 400);
    }

    if (role === 'parent') {
      const rel = String(b.relationship ?? '').trim() || null;
      const { error: e2 } = await db.from('parent_students').insert(childIds.map((sid) => ({ parent_id: row.id, student_id: sid, relationship: rel })));
      if (e2) {
        await db.from('app_users').delete().eq('id', row.id);
        return json({ error: e2.message }, 400);
      }
    }
    await db.from('audit_log').insert({ ...actor, action: 'LOGIN_CREATED', detail: `Administrator created a ${role} login for ${fullName}` }).then(() => {}, () => {});
    return json({ ok: true, user_id: row.id, phone });
  }

  return json({ error: 'Unknown action.' }, 400);
});
