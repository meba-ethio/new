import { useCallback, useEffect, useMemo, useState } from 'react';
import { ethDateTime } from '@/lib/ethDate';
import { Download, Printer, Trash2 } from 'lucide-react';
import { printPayslip } from '@/lib/receipt';
import AttendanceTracker from '@/components/AttendanceTracker';
import GradeEntry from '@/components/GradeEntry';
import { listRows, removeRow, saveRow, type Row } from '@/lib/admin';
import { supabase } from '@/lib/supabase';
import { openMaterial } from '@/lib/files';
import { ethMonthLabel, letterGrade, scoreColor } from '@/lib/constants';
import type { Attendance, Mark, Student } from '@/lib/types';

type Sub = 'students' | 'attendance' | 'grades' | 'performance' | 'materials' | 'announcements' | 'payroll';
const SUBS: { id: Sub; label: string }[] = [
  { id: 'students', label: 'My Students' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'grades', label: 'Grades & Marks' },
  { id: 'performance', label: 'Class Performance' },
  { id: 'materials', label: 'Learning Materials' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'payroll', label: 'My Payroll' },
];

const box = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-5';
const field = 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500';
const btn = 'px-4 py-2 rounded-lg text-sm font-semibold text-white bg-teal-600 hover:bg-teal-500 disabled:opacity-50';

interface Props {
  fixedTeacherId?: string | null;
  students: Student[];
  marks: Mark[];
  attendance: Attendance[];
  onDataChanged: () => void;
}

export default function TeacherPortal({ fixedTeacherId = null, students, marks, attendance, onDataChanged }: Props) {
  const [sub, setSub] = useState<Sub>('students');
  const [teachers, setTeachers] = useState<Row[]>([]);
  const [classes, setClasses] = useState<Row[]>([]);
  const [assignments, setAssignments] = useState<Row[]>([]);
  const [courses, setCourses] = useState<Row[]>([]);
  const [materials, setMaterials] = useState<Row[]>([]);
  const [notes, setNotes] = useState<Row[]>([]);
  const [staff, setStaff] = useState<Row[]>([]);
  const [payroll, setPayroll] = useState<Row[]>([]);
  const [teacherId, setTeacherId] = useState(() => fixedTeacherId ?? localStorage.getItem('teacher_id') ?? '');
  const [classId, setClassId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const load = useCallback(async () => {
    try {
      const [t, c, a, co, m, n] = await Promise.all(
        ['teachers', 'classes', 'class_assignments', 'courses', 'materials', 'announcements'].map(listRows)
      );
      setTeachers(t); setClasses(c); setAssignments(a); setCourses(co); setMaterials(m); setNotes(n);
      setError(null);
      // payroll is optional: a missing migration must not break the rest of the page
      try {
        const [st, pr] = await Promise.all(['staff_members', 'payroll'].map(listRows));
        setStaff(st); setPayroll(pr);
      } catch { setStaff([]); setPayroll([]); }
    } catch {
      setError('Could not load data. Make sure the latest database migrations have been applied.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const myClasses = useMemo(() => {
    const ids = new Set(assignments.filter((a) => a.teacher_id === teacherId).map((a) => a.class_id));
    return classes.filter((c) => ids.has(c.id ?? null) || c.homeroom_teacher_id === teacherId);
  }, [assignments, classes, teacherId]);

  useEffect(() => {
    if (!myClasses.some((c) => c.id === classId)) setClassId(String(myClasses[0]?.id ?? ''));
  }, [myClasses, classId]);

  const cls = myClasses.find((c) => c.id === classId);
  const label = (c: Row) => `Grade ${c.grade}${c.section}`;
  const classStudents = useMemo(
    () => students.filter((s) => cls && s.grade === cls.grade && s.section === cls.section && s.status === 'active'),
    [students, cls]
  );
  const ids = new Set(classStudents.map((s) => s.id));
  const classMarks = marks.filter((m) => ids.has(m.student_id));
  const classAtt = attendance.filter((a) => ids.has(a.student_id));

  const perf = useMemo(() => {
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    const bySubject: Record<string, number[]> = {};
    classMarks.forEach((m) => (bySubject[m.subject] ??= []).push(Number(m.score)));
    const rows = classStudents.map((s) => ({ s, avg: avg(classMarks.filter((m) => m.student_id === s.id).map((m) => Number(m.score))) }));
    return {
      overall: avg(classMarks.map((m) => Number(m.score))),
      subjects: Object.entries(bySubject).map(([k, v]) => [k, avg(v)] as [string, number | null]),
      rows: rows.sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1)),
      present: classAtt.length ? (classAtt.filter((a) => a.status !== 'absent').length / classAtt.length) * 100 : null,
    };
  }, [classMarks, classStudents, classAtt]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try { await fn(); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); }
    setBusy(false);
  }

  const upload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !classId) return;
    run(async () => {
      const path = `${classId}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`;
      const up = await supabase.storage.from('materials').upload(path, file);
      if (up.error) throw up.error;
      await saveRow('materials', { teacher_id: teacherId, class_id: classId, title, description: text || null, file_url: path, file_path: path });
      setTitle(''); setText(''); setFile(null);
    });
  };

  const removeMaterial = (m: Row) => run(async () => {
    await supabase.storage.from('materials').remove([String(m.file_path)]);
    await removeRow('materials', String(m.id));
  });

  const announce = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await saveRow('announcements', { teacher_id: teacherId, class_id: classId, title, body: text });
      setTitle(''); setText('');
    });
  };

  const forClass = (rows: Row[]) => rows.filter((r) => r.class_id === classId).reverse();
  const myCourses = Array.from(new Set(assignments.filter((a) => a.teacher_id === teacherId && a.class_id === classId)
    .map((a) => String(courses.find((c) => c.id === a.course_id)?.name ?? '')).filter(Boolean)));
  const courseNames = myCourses.join(', ');

  return (
    <div className="space-y-4">
      <div className={`${box} flex flex-wrap items-end gap-4`}>
        {fixedTeacherId === null ? (
        <label className="text-sm font-medium text-slate-700">
          <span className="block mb-1">Teacher</span>
          <select className={field} value={teacherId} onChange={(e) => { setTeacherId(e.target.value); localStorage.setItem('teacher_id', e.target.value); }}>
            <option value="">Select your name…</option>
            {teachers.map((t) => <option key={String(t.id)} value={String(t.id)}>{String(t.full_name)}</option>)}
          </select>
        </label>
        ) : (
          <p className="text-sm font-semibold text-slate-700 pb-2">{String(teachers.find((t) => t.id === teacherId)?.full_name ?? 'Teacher account not linked to a teacher record')}</p>
        )}
        <label className="text-sm font-medium text-slate-700">
          <span className="block mb-1">Class</span>
          <select className={field} value={classId} onChange={(e) => setClassId(e.target.value)} disabled={!myClasses.length}>
            {myClasses.length === 0 && <option>No classes assigned</option>}
            {myClasses.map((c) => <option key={String(c.id)} value={String(c.id)}>{label(c)}</option>)}
          </select>
        </label>
        {courseNames && <p className="text-sm text-slate-500 pb-2">Teaching: {courseNames}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        {SUBS.map((s) => (
          <button key={s.id} onClick={() => { setSub(s.id); setTitle(''); setText(''); }} className={`px-3 py-2 rounded-lg text-sm font-semibold ${sub === s.id ? 'bg-teal-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'}`}>{s.label}</button>
        ))}
      </div>
      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-5 py-4 text-sm">{error}</div>}

      {sub === 'payroll' ? (
        <div className="space-y-4">
          {(() => {
            const me = staff.find((s) => s.teacher_id === teacherId);
            if (!me) return <div className={`${box} text-center text-slate-500`}>Your payroll record is not set up yet. Ask the administrator to link it under Admin → Staff → Linked teacher.</div>;
            const slips = payroll.filter((p) => p.staff_id === me.id).slice().sort((a, b) => String(b.month).localeCompare(String(a.month)));
            const net = (p: Row) => Number(p.base_salary ?? 0) + Number(p.allowances ?? 0) - Number(p.deductions ?? 0);
            const fmt = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            return (
              <>
                <div className={box}>
                  <p className="text-sm text-slate-500">Employee</p>
                  <p className="font-semibold text-slate-900">{String(me.full_name)}</p>
                  <p className="text-sm text-slate-600 mt-1">{[me.position, me.phone, `Status: ${String(me.status)}`].filter(Boolean).map(String).join(' · ')}</p>
                  <p className="text-sm text-slate-600">Monthly base salary: <b>{fmt(Number(me.base_salary ?? 0))}</b></p>
                </div>
                <div className={box}>
                  <h3 className="font-semibold mb-2">My payslips</h3>
                  {slips.map((p) => (
                    <div key={String(p.id)} className="flex flex-wrap items-center justify-between gap-2 py-3 border-b border-slate-50 text-sm">
                      <div>
                        <p className="font-medium">{ethMonthLabel(p.month)}</p>
                        <p className="text-xs text-slate-500">Base {fmt(Number(p.base_salary))} + allowances {fmt(Number(p.allowances))} − deductions {fmt(Number(p.deductions))}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <b>{fmt(net(p))}</b>
                        <span className={`px-2 py-0.5 rounded border text-xs font-semibold ${p.paid ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>{p.paid ? 'Paid' : 'Not yet paid'}</span>
                        <button onClick={() => printPayslip({ name: String(me.full_name), position: String(me.position ?? ''), monthLabel: ethMonthLabel(p.month), base: Number(p.base_salary), allowances: Number(p.allowances), deductions: Number(p.deductions), paid: Boolean(p.paid) })} className="px-2.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50 flex items-center gap-1"><Printer className="w-3.5 h-3.5" />Payslip</button>
                      </div>
                    </div>
                  ))}
                  {slips.length === 0 && <p className="text-sm text-slate-400 py-4 text-center">No payslips yet. You will be notified when the administrator prepares one.</p>}
                </div>
              </>
            );
          })()}
        </div>
      ) : !cls ? (
        <div className={`${box} text-center text-slate-500`}>Choose a teacher with assigned classes. Admins can assign classes under Admin → Assignments.</div>
      ) : sub === 'students' ? (
        <div className={box}>
          <h2 className="font-semibold text-slate-900 mb-3">{label(cls)} — {classStudents.length} students</h2>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Name</th><th>Gender</th><th>Guardian</th><th>Phone</th></tr></thead>
            <tbody>{classStudents.map((s) => (
              <tr key={s.id} className="border-b border-slate-50"><td className="py-2">{s.full_name}</td><td>{s.gender}</td><td>{s.guardian_name ?? '—'}</td><td>{s.guardian_phone ?? '—'}</td></tr>
            ))}</tbody>
          </table>
        </div>
      ) : sub === 'attendance' ? (
        <AttendanceTracker students={classStudents} attendance={attendance} onDataChanged={onDataChanged} />
      ) : sub === 'grades' ? (
        myCourses.length ? (
          <GradeEntry students={classStudents} marks={marks} onDataChanged={onDataChanged} allowedSubjects={myCourses} lockedGrade={Number(cls.grade)} />
        ) : (
          <div className={`${box} text-center text-slate-500`}>No course is assigned to you in {label(cls)} yet, so you cannot enter grades here. Ask the administrator to assign one under Admin → Assignments.</div>
        )
      ) : sub === 'performance' ? (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className={box}><p className="text-sm text-slate-500">Class average</p><p className="text-3xl font-bold">{perf.overall?.toFixed(1) ?? '—'}</p></div>
            <div className={box}><p className="text-sm text-slate-500">Attendance rate</p><p className="text-3xl font-bold">{perf.present === null ? '—' : `${perf.present.toFixed(0)}%`}</p></div>
            <div className={box}><p className="text-sm text-slate-500">Below 50 average</p><p className="text-3xl font-bold">{perf.rows.filter((r) => r.avg !== null && r.avg < 50).length}</p></div>
          </div>
          <div className={box}>
            <h3 className="font-semibold mb-3">By subject</h3>
            <div className="flex flex-wrap gap-2">{perf.subjects.map(([k, v]) => (
              <span key={k} className={`px-3 py-1.5 rounded-lg border text-sm ${scoreColor(v ?? 0)}`}>{k}: {v?.toFixed(1)}</span>
            ))}{perf.subjects.length === 0 && <p className="text-sm text-slate-400">No marks recorded yet.</p>}</div>
          </div>
          <div className={box}>
            <h3 className="font-semibold mb-3">Student ranking</h3>
            {perf.rows.map((r, i) => (
              <div key={r.s.id} className="flex items-center justify-between py-2 border-b border-slate-50 text-sm">
                <span>{i + 1}. {r.s.full_name}</span>
                <span className={`px-2 py-0.5 rounded border ${scoreColor(r.avg ?? 0)}`}>{r.avg === null ? 'No marks' : `${r.avg.toFixed(1)} (${letterGrade(r.avg)})`}</span>
              </div>
            ))}
          </div>
        </div>
      ) : sub === 'materials' ? (
        <div className="space-y-4">
          <form onSubmit={upload} className={`${box} space-y-3`}>
            <h3 className="font-semibold">Upload for {label(cls)}</h3>
            <input className={field} placeholder="Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
            <input className={field} placeholder="Description (optional)" value={text} onChange={(e) => setText(e.target.value)} />
            <input type="file" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
            <button className={btn} disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</button>
          </form>
          <div className={box}>
            {forClass(materials).map((m) => (
              <div key={String(m.id)} className="flex items-center justify-between py-2 border-b border-slate-50 text-sm">
                <div><p className="font-medium">{String(m.title)}</p><p className="text-slate-500">{String(m.description ?? '')}</p></div>
                <div className="flex gap-2">
                  <button onClick={() => run(() => openMaterial(String(m.file_path)))} aria-label="Download" className="p-2 text-slate-500 hover:text-teal-700"><Download className="w-4 h-4" /></button>
                  <button onClick={() => removeMaterial(m)} aria-label="Delete" className="p-2 text-slate-500 hover:text-rose-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
            {forClass(materials).length === 0 && <p className="text-sm text-slate-400">No materials yet.</p>}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <form onSubmit={announce} className={`${box} space-y-3`}>
            <h3 className="font-semibold">Announce to {label(cls)}</h3>
            <input className={field} placeholder="Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
            <textarea className={field} rows={3} placeholder="Message" required value={text} onChange={(e) => setText(e.target.value)} />
            <button className={btn} disabled={busy}>Send</button>
          </form>
          <div className={box}>
            {forClass(notes).map((n) => (
              <div key={String(n.id)} className="flex items-start justify-between py-3 border-b border-slate-50 text-sm">
                <div><p className="font-medium">{String(n.title)}</p><p className="text-slate-600">{String(n.body)}</p>
                  <p className="text-xs text-slate-400 mt-1">{ethDateTime(n.created_at)}</p></div>
                <button onClick={() => run(() => removeRow('announcements', String(n.id)))} aria-label="Delete" className="p-2 text-slate-500 hover:text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
            {forClass(notes).length === 0 && <p className="text-sm text-slate-400">No announcements yet.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
