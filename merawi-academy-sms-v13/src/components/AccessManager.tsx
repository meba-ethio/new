import { useMemo, useState } from 'react';
import { Copy, KeyRound, RefreshCw, UserPlus, Check } from 'lucide-react';
import { createLogin, generatePassword, setUserPassword } from '@/lib/adminUsers';
import { accountLabel } from '@/lib/phone';
import { SCHOOL_NAME } from '@/lib/brand';
import type { Row } from '@/lib/admin';

const box = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-5';
const field = 'w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500';
const btn = 'px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-teal-600 hover:bg-teal-500 disabled:opacity-50';

type Role = 'teacher' | 'student' | 'parent';
const ROLES: { id: Role; label: string }[] = [
  { id: 'teacher', label: 'Teacher' },
  { id: 'student', label: 'Student' },
  { id: 'parent', label: 'Parent' },
];

interface Props {
  teachers: Row[];
  students: Row[];
  users: Row[];
  onChanged: () => void;
}

interface Result { who: string; phone: string; password: string }

function CredentialCard({ r, onClose }: { r: Result; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `${SCHOOL_NAME}\nName: ${r.who}\nPhone: ${r.phone}\nPassword: ${r.password}\nSign in: ${window.location.origin}`;
  return (
    <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-sm space-y-2">
      <p className="font-semibold text-emerald-800">Done. Give these sign-in details to {r.who}:</p>
      <p>Phone: <span className="font-mono font-semibold">{r.phone}</span></p>
      <p>Password: <span className="font-mono font-semibold">{r.password}</span></p>
      <p className="text-xs text-emerald-700">This password is shown only now. Copy it before closing.</p>
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-semibold">
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}{copied ? 'Copied' : 'Copy details'}
        </button>
        <button type="button" onClick={onClose} className="px-3 py-2 text-emerald-800 font-semibold">Close</button>
      </div>
    </div>
  );
}

function PasswordInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-2">
      <input className={`${field} font-mono`} placeholder="Password (min 6 characters)" minLength={6} required value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" onClick={() => onChange(generatePassword())} title="Generate a password" aria-label="Generate a password" className="px-3 rounded-lg border border-slate-300 text-slate-600 hover:text-teal-700"><RefreshCw className="w-4 h-4" /></button>
    </div>
  );
}

export default function AccessManager({ teachers, students, users, onChanged }: Props) {
  const [role, setRole] = useState<Role>('teacher');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState(() => generatePassword());
  const [teacherId, setTeacherId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [children, setChildren] = useState<string[]>([]);
  const [relationship, setRelationship] = useState('');
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const [resetId, setResetId] = useState('');
  const [resetPw, setResetPw] = useState(() => generatePassword());

  const withLogin = useMemo(() => ({
    teacher: new Set(users.map((u) => u.teacher_id).filter(Boolean)),
    student: new Set(users.map((u) => u.student_id).filter(Boolean)),
  }), [users]);
  const freeTeachers = teachers.filter((t) => !withLogin.teacher.has(t.id ?? null));
  const freeStudents = students.filter((s) => s.status === 'active' && !withLogin.student.has(s.id ?? null));
  const sLabel = (s: Row) => `${s.full_name} · Grade ${s.grade}${s.section}`;
  const shownKids = students.filter((s) => s.status === 'active' && sLabel(s).toLowerCase().includes(filter.toLowerCase()));

  function pickTeacher(id: string) {
    setTeacherId(id);
    const t = teachers.find((x) => x.id === id);
    if (t) { setName(String(t.full_name)); if (t.phone) setPhone(String(t.phone)); }
  }
  function pickStudent(id: string) {
    setStudentId(id);
    const s = students.find((x) => x.id === id);
    if (s) { setName(String(s.full_name)); if (!phone && s.guardian_phone) setPhone(String(s.guardian_phone)); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setResult(null);
    try {
      await createLogin({
        role, full_name: name.trim(), phone, password,
        teacher_id: role === 'teacher' ? teacherId || undefined : undefined,
        student_id: role === 'student' ? studentId : undefined,
        child_ids: role === 'parent' ? children : undefined,
        relationship: role === 'parent' ? relationship : undefined,
      });
      setResult({ who: name.trim(), phone, password });
      setName(''); setPhone(''); setTeacherId(''); setStudentId(''); setChildren([]); setRelationship('');
      setPassword(generatePassword());
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    const u = users.find((x) => x.id === resetId);
    if (!u) return;
    setBusy(true); setError(null); setResult(null);
    try {
      await setUserPassword(resetId, resetPw);
      setResult({ who: String(u.full_name), phone: accountLabel(u.email, u.phone), password: resetPw });
      setResetPw(generatePassword());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-5 py-4 text-sm">{error}</div>}
      {result && <CredentialCard r={result} onClose={() => setResult(null)} />}

      <form onSubmit={submit} className={`${box} max-w-2xl space-y-4`}>
        <div>
          <h2 className="font-semibold text-slate-900 flex items-center gap-2"><UserPlus className="w-5 h-5 text-teal-600" />Create a login</h2>
          <p className="text-sm text-slate-500">The person signs in with this phone number and the password you set. Register students under <b>Students</b> first.</p>
        </div>

        <div className="flex gap-2">
          {ROLES.map((r) => (
            <button key={r.id} type="button" onClick={() => { setRole(r.id); setError(null); }} className={`px-4 py-2 rounded-lg text-sm font-semibold ${role === r.id ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600 hover:text-slate-900'}`}>{r.label}</button>
          ))}
        </div>

        {role === 'teacher' && (
          <label className="block text-sm font-medium text-slate-700"><span className="block mb-1">Registered teacher (or leave empty to register a new one)</span>
            <select className={field} value={teacherId} onChange={(e) => pickTeacher(e.target.value)}>
              <option value="">— New teacher —</option>
              {freeTeachers.map((t) => <option key={String(t.id)} value={String(t.id)}>{String(t.full_name)}</option>)}
            </select>
          </label>
        )}
        {role === 'student' && (
          <label className="block text-sm font-medium text-slate-700"><span className="block mb-1">Student</span>
            <select className={field} required value={studentId} onChange={(e) => pickStudent(e.target.value)}>
              <option value="">Select a student…</option>
              {freeStudents.map((s) => <option key={String(s.id)} value={String(s.id)}>{sLabel(s)}</option>)}
            </select>
          </label>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-sm font-medium text-slate-700"><span className="block mb-1">Full name</span>
            <input className={field} required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="block text-sm font-medium text-slate-700"><span className="block mb-1">Phone number (used to sign in)</span>
            <input className={field} required inputMode="tel" placeholder="09XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
        </div>

        {role === 'parent' && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">Children ({children.length} selected)</p>
            <input className={field} placeholder="Search students…" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
              {shownKids.map((s) => (
                <label key={String(s.id)} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50">
                  <input type="checkbox" checked={children.includes(String(s.id))} onChange={(e) => setChildren(e.target.checked ? [...children, String(s.id)] : children.filter((x) => x !== s.id))} />
                  {sLabel(s)}
                </label>
              ))}
              {shownKids.length === 0 && <p className="px-3 py-4 text-sm text-slate-400">No students found.</p>}
            </div>
            <input className={field} placeholder="Relationship (Mother, Father, Guardian…)" value={relationship} onChange={(e) => setRelationship(e.target.value)} />
          </div>
        )}

        <div>
          <p className="text-sm font-medium text-slate-700 mb-1">Password (you give it to the person)</p>
          <PasswordInput value={password} onChange={setPassword} />
        </div>

        <button disabled={busy || (role === 'parent' && children.length === 0)} className={btn}>{busy ? 'Please wait…' : 'Create login'}</button>
      </form>

      <form onSubmit={reset} className={`${box} max-w-2xl space-y-4`}>
        <div>
          <h2 className="font-semibold text-slate-900 flex items-center gap-2"><KeyRound className="w-5 h-5 text-teal-600" />Reset a password</h2>
          <p className="text-sm text-slate-500">Forgot or lost a password? Set a new one and give it to the person.</p>
        </div>
        <select className={field} required value={resetId} onChange={(e) => setResetId(e.target.value)}>
          <option value="">Select an account…</option>
          {users.filter((u) => u.role !== 'admin').map((u) => (
            <option key={String(u.id)} value={String(u.id)}>{String(u.full_name)} · {String(u.role)} · {accountLabel(u.email, u.phone)}</option>
          ))}
        </select>
        <PasswordInput value={resetPw} onChange={setResetPw} />
        <button disabled={busy || !resetId} className={btn}>{busy ? 'Please wait…' : 'Set new password'}</button>
      </form>
    </div>
  );
}
