import StudentAvatar from '@/components/StudentAvatar';
import { ethDate, ethDateTime } from '@/lib/ethDate';
import { useYear } from '@/lib/year';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Printer, AlertTriangle } from 'lucide-react';
import ReportCardView from '@/components/ReportCard';
import { listRows, type Row } from '@/lib/admin';
import { reportError } from '@/lib/errors';
import PaymentSubmit from '@/components/PaymentSubmit';
import { printReceipt as openReceipt } from '@/lib/receipt';
import { openMaterial } from '@/lib/files';
import { TERMS, STATUS_LABELS, letterGrade, scoreColor } from '@/lib/constants';
import type { Attendance, Mark, ReportRemark, Student } from '@/lib/types';

type Sub = 'overview' | 'grades' | 'report' | 'attendance' | 'fees' | 'announcements' | 'materials' | 'schedule';
const SUBS: { id: Sub; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'grades', label: 'Results' },
  { id: 'report', label: 'Report Card' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'fees', label: 'Fees & Payments' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'materials', label: 'Materials' },
  { id: 'schedule', label: 'Class Schedule' },
];

const box = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-5';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const money = (v: unknown) => Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface Props {
  students: Student[]; // RLS: a student receives only themself, a parent only their own children
  marks: Mark[];
  attendance: Attendance[];
  remarks: ReportRemark[];
  userId: string;
  role: 'student' | 'parent';
}

export default function FamilyPortal({ students, marks, attendance, remarks, userId, role }: Props) {
  const { subjects: courseNames } = useYear();
  const [childId, setChildId] = useState<string | null>(null);
  const [sub, setSub] = useState<Sub>('overview');
  const [data, setData] = useState<Record<string, Row[]>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const names = ['fees', 'payments', 'materials', 'announcements', 'class_schedule', 'classes', 'courses', 'teachers', 'parent_students', 'payment_submissions'];
      // one table the role cannot read (e.g. parent links for a student) must not break the page
      const res = await Promise.allSettled(names.map(listRows));
      setData(Object.fromEntries(names.map((n, i) => [n, (res[i] as PromiseFulfilledResult<Row[]>).value ?? []])));
      if (res.every((r) => r.status === 'rejected')) throw (res[0] as PromiseRejectedResult).reason;
      setError(null);
    } catch (e) {
      reportError(e, 'Portal.load');
      setError('Could not load your data. Please refresh the page.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const d = (t: string) => data[t] ?? [];
  const child = students.find((s) => s.id === childId) ?? students[0] ?? null;
  const cid = child?.id ?? '';

  const cMarks = useMemo(() => marks.filter((m) => m.student_id === cid), [marks, cid]);
  const cAtt = useMemo(() => attendance.filter((a) => a.student_id === cid).slice().sort((a, b) => b.date.localeCompare(a.date)), [attendance, cid]);
  const cFees = d('fees').filter((f) => f.student_id === cid);
  const cPays = d('payments').filter((p) => p.student_id === cid);
  const myClass = d('classes').find((c) => child && c.grade === child.grade && c.section === child.section);
  const relationship = d('parent_students').find((l) => l.student_id === cid)?.relationship;

  const billed = cFees.reduce((a, f) => a + Number(f.amount), 0);
  const paid = cPays.reduce((a, p) => a + Number(p.amount), 0);
  const balance = billed - paid;

  const byTerm = useMemo(() => {
    const out: Record<string, Record<string, number>> = {};
    cMarks.forEach((m) => { (out[m.subject] ??= {})[m.term] = Number(m.score); });
    return out;
  }, [cMarks]);
  const subjects = Array.from(new Set([...courseNames, ...cMarks.map((m) => m.subject)])).filter((s) => byTerm[s]);
  const avg = cMarks.length ? cMarks.reduce((a, m) => a + Number(m.score), 0) / cMarks.length : null;

  const att = {
    present: cAtt.filter((a) => a.status === 'present').length,
    late: cAtt.filter((a) => a.status === 'late').length,
    absent: cAtt.filter((a) => a.status === 'absent').length,
  };
  const attTotal = att.present + att.late + att.absent;
  const attRate = attTotal ? Math.round(((att.present + att.late) / attTotal) * 100) : null;

  const cAnn = d('announcements').filter((n) => n.class_id == null || n.class_id === myClass?.id);
  const cMat = d('materials').filter((m) => m.class_id === myClass?.id);
  const schedule = d('class_schedule').filter((s) => s.class_id === myClass?.id);
  const periods = Array.from(new Set(schedule.map((s) => Number(s.period)))).sort((a, b) => a - b);

  function printReceipt(p: Row) {
    openReceipt({
      payment: p,
      fee: cFees.find((f) => f.id === p.fee_id),
      studentName: child?.full_name ?? '',
      className: child ? `Grade ${child.grade}${child.section}` : '',
      billed,
      paidTotal: paid,
    });
  }

  if (!child) {
    return (
      <div className={`${box} text-center text-slate-500`}>
        {role === 'student'
          ? 'Your account is not linked to a student record yet. Ask an administrator to link it under Admin → User Accounts.'
          : 'No children are linked to your account yet. Ask an administrator to link your child under Admin → Parent–Child Links.'}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {students.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-500">My children:</span>
          {students.map((s) => (
            <button key={s.id} onClick={() => setChildId(s.id)} className={`px-4 py-2 rounded-xl text-sm font-semibold border ${s.id === cid ? 'bg-gradient-to-br from-teal-600 to-cyan-600 text-white border-transparent shadow-sm' : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'}`}>
              {s.full_name} <span className="opacity-75">· Grade {s.grade}{s.section}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {SUBS.map((s) => (
          <button key={s.id} onClick={() => setSub(s.id)} className={`px-3 py-2 rounded-lg text-sm font-semibold ${sub === s.id ? 'bg-teal-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'}`}>{s.label}</button>
        ))}
      </div>
      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-5 py-4 text-sm">{error}</div>}

      {sub === 'overview' && (
        <div className="space-y-4">
          <div className={`${box} flex flex-wrap items-center justify-between gap-3`}>
            <div>
              <div className="flex items-center gap-3">
                <StudentAvatar student={child} className="w-14 h-14 text-base" />
                <h2 className="text-lg font-semibold text-slate-900">{child.full_name}</h2>
              </div>
              <p className="text-sm text-slate-500">Grade {child.grade}{child.section} · {child.gender === 'M' ? 'Male' : 'Female'} · {STATUS_LABELS[child.status] ?? child.status}{relationship ? ` · You: ${String(relationship)}` : ''}</p>
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <button onClick={() => setSub('grades')} className={`${box} text-left hover:border-teal-300`}>
              <p className="text-sm text-slate-500">Average score</p>
              <p className="text-3xl font-bold text-teal-700">{avg === null ? '—' : `${avg.toFixed(1)}`}</p>
              <p className="text-xs text-slate-400">{avg === null ? 'No grades yet' : `Grade ${letterGrade(avg)}`}</p>
            </button>
            <button onClick={() => setSub('attendance')} className={`${box} text-left hover:border-teal-300`}>
              <p className="text-sm text-slate-500">Attendance rate</p>
              <p className="text-3xl font-bold text-emerald-600">{attRate === null ? '—' : `${attRate}%`}</p>
              <p className="text-xs text-slate-400">{att.absent} absent · {att.late} late</p>
            </button>
            <button onClick={() => setSub('fees')} className={`${box} text-left hover:border-teal-300`}>
              <p className="text-sm text-slate-500">Fee balance</p>
              <p className={`text-3xl font-bold ${balance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{money(balance)}</p>
              <p className="text-xs text-slate-400">{balance > 0 ? 'Payment due' : 'Fully paid'}</p>
            </button>
          </div>
          {(balance > 0 || att.absent >= 3) && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl px-5 py-4 text-sm flex gap-3">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <ul className="space-y-1">
                {balance > 0 && <li>An outstanding fee balance of {money(balance)} remains.</li>}
                {att.absent >= 3 && <li>{child.full_name} has been absent {att.absent} times.</li>}
              </ul>
            </div>
          )}
          <div className={box}>
            <h3 className="font-semibold mb-3">Contact & profile</h3>
            <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
              {[
                ['Date of birth', child.date_of_birth ?? '—'],
                ['Guardian', child.guardian_name ?? '—'],
                ['Guardian phone', child.guardian_phone ?? '—'],
                ['Address', child.address ?? '—'],
              ].map(([k, v]) => (
                <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-medium text-slate-900">{v}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      )}

      {sub === 'grades' && (
        <div className={`${box} overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Subject</th>{TERMS.map((t) => <th key={t}>{t}</th>)}</tr></thead>
            <tbody>
              {subjects.map((s) => (
                <tr key={s} className="border-b border-slate-50">
                  <td className="py-2 font-medium">{s}</td>
                  {TERMS.map((t) => {
                    const v = byTerm[s]?.[t];
                    return <td key={t}>{v === undefined ? '—' : <span className={`px-2 py-0.5 rounded border ${scoreColor(v)}`}>{v} ({letterGrade(v)})</span>}</td>;
                  })}
                </tr>
              ))}
              {subjects.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-slate-400">No grades recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {sub === 'report' && (
        <ReportCardView students={[child]} marks={cMarks} attendance={cAtt} remarks={remarks.filter((r) => r.student_id === cid)} selectedId={cid} onSelect={() => {}} onRemarksChanged={() => {}} readOnly />
      )}

      {sub === 'attendance' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className={box}><p className="text-sm text-slate-500">Present</p><p className="text-3xl font-bold text-emerald-600">{att.present}</p></div>
            <div className={box}><p className="text-sm text-slate-500">Late</p><p className="text-3xl font-bold text-amber-600">{att.late}</p></div>
            <div className={box}><p className="text-sm text-slate-500">Absent</p><p className="text-3xl font-bold text-rose-600">{att.absent}</p></div>
          </div>
          <div className={box}>
            {cAtt.map((a) => (
              <div key={a.id} className="flex justify-between py-2 border-b border-slate-50 text-sm">
                <span>{ethDate(a.date)}</span>
                <span className={`capitalize font-medium ${a.status === 'absent' ? 'text-rose-600' : a.status === 'late' ? 'text-amber-600' : 'text-emerald-600'}`}>{a.status}</span>
              </div>
            ))}
            {cAtt.length === 0 && <p className="text-sm text-slate-400">No attendance recorded yet.</p>}
          </div>
        </div>
      )}

      {sub === 'fees' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className={box}><p className="text-sm text-slate-500">Total billed</p><p className="text-2xl font-bold">{money(billed)}</p></div>
            <div className={box}><p className="text-sm text-slate-500">Total paid</p><p className="text-2xl font-bold text-emerald-600">{money(paid)}</p></div>
            <div className={box}><p className="text-sm text-slate-500">Balance due</p><p className={`text-2xl font-bold ${balance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{money(balance)}</p></div>
          </div>
          <div className={box}>
            <h3 className="font-semibold mb-3">Fees</h3>
            {cFees.map((f) => {
              const fp = cPays.filter((p) => p.fee_id === f.id).reduce((a, p) => a + Number(p.amount), 0);
              return (
                <div key={String(f.id)} className="flex justify-between py-2 border-b border-slate-50 text-sm">
                  <span>{String(f.title)} {f.term ? `· ${String(f.term)}` : ''}{f.due_date ? ` · due ${ethDate(f.due_date)}` : ''}</span>
                  <span>{money(f.amount)}{fp > 0 && <span className="text-emerald-600 ml-2">(paid {money(fp)})</span>}</span>
                </div>
              );
            })}
            {cFees.length === 0 && <p className="text-sm text-slate-400">No fees recorded.</p>}
          </div>
          <PaymentSubmit studentId={cid} submittedBy={userId} fees={cFees} payments={cPays} submissions={d('payment_submissions')} onChanged={load} onReceipt={printReceipt} />
          <div className={box}>
            <h3 className="font-semibold mb-3">Payment history & receipts</h3>
            {cPays.map((p) => (
              <div key={String(p.id)} className="flex items-center justify-between py-2 border-b border-slate-50 text-sm">
                <span>{ethDate(p.paid_at)}{p.paid_for_month ? ` · ${String(p.paid_for_month)} ${String(p.academic_year)}` : ''} · {String(p.receipt_no)} · {String(p.method)}</span>
                <span className="flex items-center gap-2">{money(p.amount)}
                  <button onClick={() => printReceipt(p)} aria-label="Print receipt" className="p-2 text-slate-500 hover:text-teal-700"><Printer className="w-4 h-4" /></button>
                </span>
              </div>
            ))}
            {cPays.length === 0 && <p className="text-sm text-slate-400">No payments yet.</p>}
          </div>
        </div>
      )}

      {sub === 'announcements' && (
        <div className={box}>
          {cAnn.slice().reverse().map((n) => (
            <div key={String(n.id)} className="py-3 border-b border-slate-50 text-sm">
              <p className="font-medium">{String(n.title)}</p><p className="text-slate-600">{String(n.body)}</p>
              <p className="text-xs text-slate-400 mt-1">{ethDateTime(n.created_at)}</p>
            </div>
          ))}
          {cAnn.length === 0 && <p className="text-sm text-slate-400">No announcements yet.</p>}
        </div>
      )}

      {sub === 'materials' && (
        <div className={box}>
          {cMat.slice().reverse().map((m) => (
            <div key={String(m.id)} className="flex items-center justify-between py-2 border-b border-slate-50 text-sm">
              <div><p className="font-medium">{String(m.title)}</p><p className="text-slate-500">{String(m.description ?? '')}</p></div>
              <button onClick={() => openMaterial(String(m.file_path)).catch(() => setError('Could not open this file.'))} aria-label="Download" className="p-2 text-slate-500 hover:text-teal-700"><Download className="w-4 h-4" /></button>
            </div>
          ))}
          {cMat.length === 0 && <p className="text-sm text-slate-400">No materials yet.</p>}
        </div>
      )}

      {sub === 'schedule' && (
        <div className={`${box} overflow-x-auto`}>
          <h3 className="font-semibold mb-3">{myClass ? `Grade ${myClass.grade}${myClass.section}` : 'Class'} timetable</h3>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Period</th>{DAYS.map((x) => <th key={x}>{x}</th>)}</tr></thead>
            <tbody>
              {periods.map((p) => (
                <tr key={p} className="border-b border-slate-50 align-top">
                  <td className="py-2 font-medium">{p}</td>
                  {DAYS.map((day) => {
                    const s = schedule.find((x) => x.day === day && Number(x.period) === p);
                    const course = d('courses').find((c) => c.id === s?.course_id)?.name;
                    const teacher = d('teachers').find((t) => t.id === s?.teacher_id)?.full_name;
                    return <td key={day} className="py-2 pr-3">{s ? <><p>{String(course ?? '—')}</p><p className="text-xs text-slate-400">{[s.start_time, s.end_time].filter(Boolean).join('–')} {teacher ? `· ${String(teacher)}` : ''}</p></> : '—'}</td>;
                  })}
                </tr>
              ))}
              {periods.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-slate-400">No schedule published yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
