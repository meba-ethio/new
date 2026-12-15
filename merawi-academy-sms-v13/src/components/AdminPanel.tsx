import { useCallback, useEffect, useState } from 'react';
import AuditLog from '@/components/AuditLog';
import { friendlyError, reportError } from '@/lib/errors';
import AccessManager from '@/components/AccessManager';
import PaymentVerification from '@/components/PaymentVerification';
import Manager, { type Field } from '@/components/Manager';
import { getSettings, listRows, removeRow, saveRow, saveSettings, type Row, type TableName } from '@/lib/admin';
import { ETH_MONTHS, GRADES, SECTIONS, ethMonthLabel, ethMonthOptions } from '@/lib/constants';
import { toEthiopian } from '@/lib/ethDate';

type Sub = TableName | 'logins' | 'settings' | 'verification' | 'audit';
const SUBS: { id: Sub; label: string }[] = [
  { id: 'logins', label: 'Create Login' },
  { id: 'teachers', label: 'Teachers' },
  { id: 'departments', label: 'Departments' },
  { id: 'classes', label: 'Classes' },
  { id: 'courses', label: 'Courses' },
  { id: 'class_assignments', label: 'Assignments' },
  { id: 'class_schedule', label: 'Class Schedule' },
  { id: 'fees', label: 'Fees' },
  { id: 'verification', label: 'Payment Verification' },
  { id: 'payments', label: 'Payments' },
  { id: 'transport_routes', label: 'Transport Routes' },
  { id: 'student_transport', label: 'Student Transport' },
  { id: 'staff_members', label: 'Staff' },
  { id: 'payroll', label: 'Payroll' },
  { id: 'app_users', label: 'User Accounts' },
  { id: 'parent_students', label: 'Parent–Child Links' },
  { id: 'settings', label: 'School Settings' },
  { id: 'audit', label: 'Audit & Error Log' },
];

const opts = (rows: Row[], label: (r: Row) => string) => rows.map((r) => ({ value: String(r.id), label: label(r) }));
const className = (c?: Row) => (c ? `Grade ${c.grade}${c.section}` : '—');

export default function AdminPanel({ currentUserId, onDataChanged }: { currentUserId: string; onDataChanged: () => void }) {
  const [sub, setSub] = useState<Sub>('logins');
  const [data, setData] = useState<Record<string, Row[]>>({});
  const [settings, setSettings] = useState<Row>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const names: TableName[] = ['departments', 'teachers', 'classes', 'courses', 'class_assignments', 'app_users', 'students', 'fees', 'payments', 'transport_routes', 'student_transport', 'staff_members', 'payroll', 'class_schedule', 'parent_students'];
      const res = await Promise.all(names.map(listRows));
      setData(Object.fromEntries(names.map((n, i) => [n, res[i]])));
      setSettings(await getSettings());
      setError(null);
    } catch (e) {
      reportError(e, 'AdminPanel.load');
      setError(friendlyError(e, 'Could not load admin data. Make sure the latest database migration has been applied.'));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const d = (t: string) => data[t] ?? [];
  const find = (t: string, id: unknown) => d(t).find((r) => r.id === id);
  const status = [{ value: 'active', label: 'Active' }, { value: 'on_leave', label: 'On leave' }, { value: 'resigned', label: 'Resigned' }];
  const teacherOpts = opts(d('teachers'), (r) => String(r.full_name));
  const deptOpts = opts(d('departments'), (r) => String(r.name));
  const parentOpts = opts(d('app_users').filter((u) => u.role === 'parent'), (r) => `${r.full_name} (${r.email})`);
  const studentOpts = opts(d('students'), (r) => `${r.full_name} (Grade ${r.grade}${r.section})`);
  const classOpts = opts(d('classes'), (r) => className(r));
  const courseOpts = opts(d('courses'), (r) => String(r.name));
  const routeOpts = opts(d('transport_routes'), (r) => String(r.name));
  const staffOpts = opts(d('staff_members'), (r) => String(r.full_name));
  const money = (v: unknown) => (v == null ? '—' : Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const studentName = (v: unknown) => String(find('students', v)?.full_name ?? '—');
  const feeLookup = (v: unknown) => { const f = find('fees', v); return f ? String(f.title) : '—'; };
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((x) => ({ value: x, label: x }));
  const net = (r: Record<string, unknown>) => money(Number(r.base_salary ?? 0) + Number(r.allowances ?? 0) - Number(r.deductions ?? 0));
  const balances = d('students').map((s) => {
    const billed = d('fees').filter((f) => f.student_id === s.id).reduce((a, f) => a + Number(f.amount), 0);
    const paid = d('payments').filter((p) => p.student_id === s.id).reduce((a, p) => a + Number(p.amount), 0);
    return { s, billed, paid, bal: billed - paid };
  }).filter((b) => b.billed > 0 || b.paid > 0);

  const configs: Record<TableName, { fields: Field[]; lookup?: Record<string, (v: unknown) => string> }> = {
    departments: { fields: [{ key: 'name', label: 'Name', required: true }, { key: 'description', label: 'Description' }] },
    teachers: {
      fields: [
        { key: 'full_name', label: 'Full name', required: true },
        { key: 'gender', label: 'Gender', type: 'select', options: [{ value: 'M', label: 'Male' }, { value: 'F', label: 'Female' }] },
        { key: 'email', label: 'Email', type: 'email' },
        { key: 'phone', label: 'Phone' },
        { key: 'department_id', label: 'Department', type: 'select', options: deptOpts },
        { key: 'status', label: 'Status', type: 'select', options: status, required: true },
      ],
      lookup: { department_id: (v) => String(find('departments', v)?.name ?? '—') },
    },
    classes: {
      fields: [
        { key: 'grade', label: 'Grade', type: 'select', options: GRADES.map((g) => ({ value: String(g), label: `Grade ${g}` })), required: true },
        { key: 'section', label: 'Section', type: 'select', options: SECTIONS.map((s) => ({ value: s, label: s })), required: true },
        { key: 'homeroom_teacher_id', label: 'Homeroom teacher', type: 'select', options: teacherOpts },
      ],
      lookup: { homeroom_teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') },
    },
    courses: {
      fields: [
        { key: 'name', label: 'Course / subject', required: true },
        { key: 'code', label: 'Code' },
        { key: 'department_id', label: 'Department', type: 'select', options: deptOpts },
      ],
      lookup: { department_id: (v) => String(find('departments', v)?.name ?? '—') },
    },
    class_assignments: {
      fields: [
        { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts, required: true },
        { key: 'class_id', label: 'Class', type: 'select', options: opts(d('classes'), (r) => className(r)), required: true },
        { key: 'course_id', label: 'Course', type: 'select', options: opts(d('courses'), (r) => String(r.name)), required: true },
      ],
      lookup: {
        teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—'),
        class_id: (v) => className(find('classes', v)),
        course_id: (v) => String(find('courses', v)?.name ?? '—'),
      },
    },
    app_users: {
      fields: [
        { key: 'full_name', label: 'Full name', required: true },
        { key: 'email', label: 'Email', type: 'email', required: true },
        { key: 'role', label: 'Role', type: 'select', required: true, lockedWhen: (row) => row?.id === currentUserId, hint: 'Admin: everything · Teacher: own classes · Student: own data · Parent: own children', options: [{ value: 'admin', label: 'Admin' }, { value: 'teacher', label: 'Teacher' }, { value: 'student', label: 'Student' }, { value: 'parent', label: 'Parent' }, { value: 'staff', label: 'Staff (read-only, legacy)' }] },
        { key: 'teacher_id', label: 'Linked teacher', type: 'select', options: teacherOpts, required: true, showIf: (v) => v.role === 'teacher' },
        { key: 'student_id', label: 'Linked student', type: 'select', options: studentOpts, required: true, showIf: (v) => v.role === 'student' },
        { key: 'active', label: 'Active (can sign in)', type: 'checkbox', lockedWhen: (row) => row?.id === currentUserId },
      ],
      lookup: { active: (v) => (v ? 'Yes' : 'No'), teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—'), student_id: studentName },
    },
    parent_students: {
      fields: [
        { key: 'parent_id', label: 'Parent (user with Parent role)', type: 'select', options: parentOpts, required: true },
        { key: 'student_id', label: 'Child (student)', type: 'select', options: studentOpts, required: true },
        { key: 'relationship', label: 'Relationship (e.g. Mother, Father, Guardian)' },
      ],
      lookup: { parent_id: (v) => String(find('app_users', v)?.full_name ?? '—'), student_id: studentName },
    },
    students: { fields: [] },
    fees: {
      fields: [
        { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true },
        { key: 'title', label: 'Fee (e.g. Tuition)', required: true },
        { key: 'term', label: 'Term' },
        { key: 'amount', label: 'Amount', type: 'number', required: true },
        { key: 'due_date', label: 'Due date', type: 'date' },
      ],
      lookup: { student_id: studentName, amount: money },
    },
    payments: {
      fields: [
        { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true },
        { key: 'fee_id', label: 'For fee', type: 'select', options: opts(d('fees'), (r) => `${studentName(r.student_id)} — ${r.title}`) },
        { key: 'amount', label: 'Amount', type: 'number', required: true },
        { key: 'method', label: 'Method', type: 'select', required: true, options: ['cash', 'bank', 'mobile'].map((x) => ({ value: x, label: x })) },
        { key: 'paid_for_month', label: 'Month paid for', type: 'select', options: ETH_MONTHS.map((m) => ({ value: m, label: m })) },
        { key: 'academic_year', label: 'Academic year (e.g. 2019)' },
        { key: 'paid_at', label: 'Date paid', type: 'date', required: true },
        { key: 'receipt_no', label: 'Receipt no. (auto if empty)' },
      ],
      lookup: { student_id: studentName, fee_id: feeLookup, amount: money },
    },
    transport_routes: {
      fields: [
        { key: 'name', label: 'Route name', required: true },
        { key: 'vehicle', label: 'Vehicle / plate' },
        { key: 'driver_name', label: 'Driver' },
        { key: 'driver_phone', label: 'Driver phone' },
        { key: 'monthly_fare', label: 'Monthly fare', type: 'number' },
      ],
      lookup: { monthly_fare: money },
    },
    student_transport: {
      fields: [
        { key: 'student_id', label: 'Student', type: 'select', options: studentOpts, required: true },
        { key: 'route_id', label: 'Route', type: 'select', options: routeOpts, required: true },
        { key: 'pickup_point', label: 'Pickup point' },
      ],
      lookup: { student_id: studentName, route_id: (v) => String(find('transport_routes', v)?.name ?? '—') },
    },
    staff_members: {
      fields: [
        { key: 'full_name', label: 'Full name', required: true },
        { key: 'position', label: 'Position' },
        { key: 'phone', label: 'Phone' },
        { key: 'base_salary', label: 'Base salary', type: 'number' },
        { key: 'teacher_id', label: 'Linked teacher (so the teacher can see their own payslips)', type: 'select', options: teacherOpts },
        { key: 'status', label: 'Status', type: 'select', options: status, required: true },
      ],
      lookup: { base_salary: money, teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') },
    },
    payroll: {
      fields: [
        { key: 'staff_id', label: 'Staff', type: 'select', options: staffOpts, required: true },
        { key: 'month', label: 'Month (Ethiopian calendar)', type: 'select', options: ethMonthOptions(toEthiopian(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate()).year), required: true },
        { key: 'base_salary', label: 'Base salary', type: 'number', required: true },
        { key: 'allowances', label: 'Allowances', type: 'number' },
        { key: 'deductions', label: 'Deductions', type: 'number' },
        { key: 'net', label: 'Net pay', computed: net },
        { key: 'paid', label: 'Paid', type: 'checkbox' },
      ],
      lookup: { staff_id: (v) => String(find('staff_members', v)?.full_name ?? '—'), month: ethMonthLabel, base_salary: money, allowances: money, deductions: money, paid: (v) => (v ? 'Yes' : 'No') },
    },
    class_schedule: {
      fields: [
        { key: 'class_id', label: 'Class', type: 'select', options: classOpts, required: true },
        { key: 'day', label: 'Day', type: 'select', options: DAYS, required: true },
        { key: 'period', label: 'Period #', type: 'number', required: true },
        { key: 'start_time', label: 'Start (e.g. 08:00)' },
        { key: 'end_time', label: 'End (e.g. 08:45)' },
        { key: 'course_id', label: 'Subject', type: 'select', options: courseOpts },
        { key: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts },
      ],
      lookup: { class_id: (v) => className(find('classes', v)), course_id: (v) => String(find('courses', v)?.name ?? '—'), teacher_id: (v) => String(find('teachers', v)?.full_name ?? '—') },
    },
  };

  async function submitSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      await saveSettings(settings);
      onDataChanged();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError(friendlyError(e, 'Could not save settings.'));
    }
  }

  const sField = (key: string, label: string) => (
    <label key={key} className="block text-sm font-medium text-slate-700">
      <span className="block mb-1">{label}</span>
      <input
        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        value={String(settings[key] ?? '')}
        onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
      />
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {SUBS.map((s) => (
          <button key={s.id} onClick={() => setSub(s.id)} className={`px-3 py-2 rounded-lg text-sm font-semibold ${sub === s.id ? 'bg-teal-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'}`}>
            {s.label}
          </button>
        ))}
      </div>
      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-5 py-4 text-sm">{error}</div>}
      {sub === 'audit' ? (
        <AuditLog />
      ) : sub === 'logins' ? (
        <AccessManager teachers={d('teachers')} students={d('students')} users={d('app_users')} onChanged={load} />
      ) : sub === 'verification' ? (
        <PaymentVerification />
      ) : sub === 'settings' ? (
        <form onSubmit={submitSettings} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 max-w-xl space-y-4">
          <h2 className="font-semibold text-slate-900">School Settings</h2>
          {sField('school_name', 'School name')}
          {sField('address', 'Address')}
          {sField('phone', 'Phone')}
          {sField('academic_year', 'Academic year (e.g. 2019) — change it only when a new year starts')}
          <label className="block text-sm font-medium text-slate-700">
            <span className="block mb-1">Current term</span>
            <select className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" value={String(settings.current_term ?? 'Term 1')} onChange={(e) => setSettings({ ...settings, current_term: e.target.value })}>
              {['Term 1', 'Term 2', 'Term 3'].map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <button className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-teal-600 hover:bg-teal-500">{saved ? 'Saved ✓' : 'Save settings'}</button>
        </form>
      ) : (
        <Manager
          key={sub}
          title={SUBS.find((s) => s.id === sub)!.label}
          rows={d(sub)}
          canDelete={sub === 'app_users' ? (r) => r.id !== currentUserId : undefined}
          fields={configs[sub].fields}
          display={(r, k) => {
            const v = r[k];
            const lk = configs[sub].lookup?.[k];
            if (lk) return lk(v);
            const f = configs[sub].fields.find((x) => x.key === k);
            if (f?.type === 'select' && f.options) return f.options.find((o) => o.value === String(v))?.label ?? (v == null ? '—' : String(v));
            return v == null || v === '' ? '—' : String(v);
          }}
          onSave={async (values, id) => {
            if (sub === 'classes') values.grade = Number(values.grade);
            if (sub === 'payments') { values.amount = Number(values.amount); if (!values.receipt_no) delete values.receipt_no; if (!values.paid_for_month) values.paid_for_month = null; if (!values.academic_year) delete values.academic_year; }
            if (sub === 'payroll') { values.allowances = Number(values.allowances ?? 0); values.deductions = Number(values.deductions ?? 0); }
            if (sub === 'staff_members' || sub === 'transport_routes') { for (const k of ['base_salary', 'monthly_fare']) if (k in values) values[k] = Number(values[k] ?? 0); }
            await saveRow(sub, values, id);
            await load();
            if (sub === 'courses') onDataChanged();
          }}
          onDelete={async (id) => {
            await removeRow(sub, id);
            await load();
            if (sub === 'courses') onDataChanged();
          }}
        />
      )}
      {sub === 'fees' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 overflow-x-auto">
          <h3 className="font-semibold text-slate-900 mb-3">Student fee balances</h3>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Student</th><th>Billed</th><th>Paid</th><th>Balance</th></tr></thead>
            <tbody>
              {balances.map((b) => (
                <tr key={String(b.s.id)} className="border-b border-slate-50">
                  <td className="py-2">{String(b.s.full_name)}</td><td>{money(b.billed)}</td><td>{money(b.paid)}</td>
                  <td className={b.bal > 0 ? 'text-rose-600 font-semibold' : 'text-emerald-600 font-semibold'}>{money(b.bal)}</td>
                </tr>
              ))}
              {balances.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-400">No fees recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
