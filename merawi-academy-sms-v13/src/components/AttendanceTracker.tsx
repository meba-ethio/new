import StudentAvatar from '@/components/StudentAvatar';
import { useYear } from '@/lib/year';
import { useEffect, useMemo, useState } from 'react';
import type { Attendance, AttendanceStatus, Student } from '@/lib/types';
import { GRADES } from '@/lib/constants';
import { upsertAttendance } from '@/lib/api';
import { CalendarCheck, Check, CheckCircle2, Clock, XCircle } from 'lucide-react';

interface Props {
  students: Student[];
  attendance: Attendance[];
  onDataChanged: () => void;
}

const STATUS_OPTIONS: { value: AttendanceStatus; label: string; icon: React.ReactNode; activeCls: string }[] = [
  {
    value: 'present',
    label: 'Present',
    icon: <CheckCircle2 className="w-4 h-4" />,
    activeCls: 'bg-emerald-500 border-emerald-500 text-white',
  },
  {
    value: 'late',
    label: 'Late',
    icon: <Clock className="w-4 h-4" />,
    activeCls: 'bg-amber-500 border-amber-500 text-white',
  },
  {
    value: 'absent',
    label: 'Absent',
    icon: <XCircle className="w-4 h-4" />,
    activeCls: 'bg-rose-500 border-rose-500 text-white',
  },
];

export default function AttendanceTracker({ students, attendance: yearAttendance, onDataChanged }: Props) {
  const { past, allAttendance } = useYear();
  const attendance = past ? yearAttendance : allAttendance;
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [grade, setGrade] = useState(1);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [saving, setSaving] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const activeStudents = useMemo(
    () =>
      students
        .filter((s) => s.status === 'active' && s.grade === grade)
        .sort((a, b) => a.full_name.localeCompare(b.full_name)),
    [students, grade]
  );

  useEffect(() => {
    const map: Record<string, AttendanceStatus> = {};
    for (const a of attendance) {
      if (a.date === date) map[a.student_id] = a.status;
    }
    setStatuses(map);
    setSavedIds(new Set());
  }, [date, grade, attendance]);

  const summary = useMemo(() => {
    const counts = { present: 0, absent: 0, late: 0 };
    Object.values(statuses).forEach((s) => {
      counts[s] += 1;
    });
    return counts;
  }, [statuses]);

  const unmarked = activeStudents.length - Object.keys(statuses).length;

  function markAll(status: AttendanceStatus) {
    const map: Record<string, AttendanceStatus> = {};
    for (const s of activeStudents) map[s.id] = status;
    setStatuses(map);
    setSavedIds(new Set());
  }

  async function saveAll() {
    setSaving(true);
    setError(null);
    try {
      const entries = Object.entries(statuses);
      for (const [studentId, status] of entries) {
        await upsertAttendance(studentId, date, status);
        setSavedIds((prev) => new Set(prev).add(studentId));
      }
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save attendance. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center">
            <CalendarCheck className="w-5 h-5 text-teal-600" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Daily attendance</h2>
            <p className="text-sm text-slate-500">Mark each student present, absent, or late</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">Grade</label>
            <select
              value={grade}
              onChange={(e) => setGrade(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition"
            >
              {GRADES.map((g) => (
                <option key={g} value={g}>Grade {g}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {activeStudents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm">
          <p className="px-5 py-12 text-center text-slate-400">
            No active students in Grade {grade}. Add students first from the Students tab.
          </p>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-center gap-4 text-sm">
              <span className="flex items-center gap-1.5 text-emerald-600 font-medium">
                <CheckCircle2 className="w-4 h-4" /> {summary.present} present
              </span>
              <span className="flex items-center gap-1.5 text-amber-600 font-medium">
                <Clock className="w-4 h-4" /> {summary.late} late
              </span>
              <span className="flex items-center gap-1.5 text-rose-600 font-medium">
                <XCircle className="w-4 h-4" /> {summary.absent} absent
              </span>
              {unmarked > 0 && (
                <span className="text-slate-400">· {unmarked} not marked</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => markAll('present')}
                disabled={past}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition"
              >
                Mark all present
              </button>
              <button
                onClick={saveAll}
                disabled={past || saving || Object.keys(statuses).length === 0}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 shadow-sm disabled:opacity-50 transition"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Saving…' : 'Save attendance'}
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left">
                  <th className="px-5 py-3 font-semibold text-slate-500">Student</th>
                  <th className="px-5 py-3 font-semibold text-slate-500 text-right">Attendance</th>
                </tr>
              </thead>
              <tbody>
                {activeStudents.map((s) => {
                  const current = statuses[s.id];
                  return (
                    <tr key={s.id} className="border-b border-slate-100 last:border-0 hover:bg-teal-50/40 transition-colors">
                      <td className="px-5 py-2.5">
                        <div className="flex items-center gap-3">
                          <StudentAvatar student={s} />
                          <div>
                            <p className="font-medium text-slate-800">{s.full_name}</p>
                            <p className="text-xs text-slate-400">Section {s.section}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {STATUS_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              disabled={past}
                              onClick={() => {
                                setStatuses((prev) => ({ ...prev, [s.id]: opt.value }));
                                setSavedIds((prev) => {
                                  const next = new Set(prev);
                                  next.delete(s.id);
                                  return next;
                                });
                              }}
                              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all duration-150 ${
                                current === opt.value
                                  ? opt.activeCls
                                  : 'border-slate-200 text-slate-500 bg-white hover:border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {opt.icon}
                              <span className="hidden sm:inline">{opt.label}</span>
                            </button>
                          ))}
                          {savedIds.has(s.id) && (
                            <Check className="w-4 h-4 text-emerald-500 ml-1" />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {error && (
        <p className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-4 py-3">{error}</p>
      )}
    </div>
  );
}
