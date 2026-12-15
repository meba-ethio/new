import { useMemo } from 'react';
import type { Attendance, Mark, Student } from '@/lib/types';
import { letterGrade } from '@/lib/constants';
import { GraduationCap, Users, TrendingUp, Trophy, Award, CalendarCheck } from 'lucide-react';

interface Props {
  students: Student[];
  marks: Mark[];
  attendance: Attendance[];
  onNavigate: (tab: 'students' | 'marks' | 'attendance') => void;
}

function StatCard({
  icon,
  label,
  value,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
      <div className="flex items-center gap-4">
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${accent}`}>
          {icon}
        </div>
        <div>
          <p className="text-sm text-slate-500 font-medium">{label}</p>
          <p className="text-2xl font-bold text-slate-900 leading-tight">{value}</p>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard({ students, marks, attendance, onNavigate }: Props) {
  const stats = useMemo(() => {
    const active = students.filter((s) => s.status === 'active');
    const avgByStudent = new Map<string, { total: number; count: number }>();
    for (const m of marks) {
      const cur = avgByStudent.get(m.student_id) ?? { total: 0, count: 0 };
      cur.total += Number(m.score);
      cur.count += 1;
      avgByStudent.set(m.student_id, cur);
    }
    let best: { student: Student; avg: number } | null = null;
    const ranked = active
      .map((s) => {
        const rec = avgByStudent.get(s.id);
        return { student: s, avg: rec && rec.count > 0 ? rec.total / rec.count : null };
      })
      .filter((r): r is { student: Student; avg: number } => r.avg !== null)
      .sort((a, b) => b.avg - a.avg);
    if (ranked.length > 0) best = ranked[0];

    const gradeAvg = new Map<number, { total: number; count: number }>();
    for (const s of active) {
      const rec = avgByStudent.get(s.id);
      if (!rec || rec.count === 0) continue;
      const cur = gradeAvg.get(s.grade) ?? { total: 0, count: 0 };
      cur.total += rec.total / rec.count;
      cur.count += 1;
      gradeAvg.set(s.grade, cur);
    }

    const byGrade = Array.from({ length: 8 }, (_, i) => ({
      grade: i + 1,
      count: active.filter((s) => s.grade === i + 1).length,
      avg: gradeAvg.get(i + 1),
    }));

    const allScores = marks.map((m) => Number(m.score));
    const schoolAvg = allScores.length
      ? allScores.reduce((a, b) => a + b, 0) / allScores.length
      : null;

    const attendanceByStudent = new Map<string, { present: number; total: number }>();
    for (const a of attendance) {
      const cur = attendanceByStudent.get(a.student_id) ?? { present: 0, total: 0 };
      cur.total += 1;
      if (a.status !== 'absent') cur.present += 1;
      attendanceByStudent.set(a.student_id, cur);
    }
    let attendanceTotal = 0;
    let attendancePresent = 0;
    attendanceByStudent.forEach((v) => {
      attendanceTotal += v.total;
      attendancePresent += v.present;
    });
    const attendanceRate =
      attendanceTotal > 0 ? (attendancePresent / attendanceTotal) * 100 : null;

    return {
      activeCount: active.length,
      best,
      byGrade,
      schoolAvg,
      total: students.length,
      attendanceRate,
      todayAttendance: attendance.filter((a) => a.date === new Date().toISOString().slice(0, 10)).length,
    };
  }, [students, marks, attendance]);

  const maxCount = Math.max(...stats.byGrade.map((g) => g.count), 1);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={<Users className="w-5 h-5 text-teal-600" />}
          label="Active students"
          value={String(stats.activeCount)}
          accent="bg-teal-50 border border-teal-100"
        />
        <StatCard
          icon={<TrendingUp className="w-5 h-5 text-cyan-600" />}
          label="School average"
          value={stats.schoolAvg !== null ? `${stats.schoolAvg.toFixed(1)}%` : '—'}
          accent="bg-cyan-50 border border-cyan-100"
        />
        <StatCard
          icon={<Trophy className="w-5 h-5 text-amber-500" />}
          label="Top student"
          value={stats.best ? stats.best.student.full_name.split(' ')[0] : '—'}
          accent="bg-amber-50 border border-amber-100"
        />
        <StatCard
          icon={<CalendarCheck className="w-5 h-5 text-sky-600" />}
          label="Attendance rate"
          value={stats.attendanceRate !== null ? `${stats.attendanceRate.toFixed(1)}%` : '—'}
          accent="bg-sky-50 border border-sky-100"
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Students per grade</h2>
            <p className="text-sm text-slate-500">Grade 1 – 8 enrollment at a glance</p>
          </div>
          <GraduationCap className="w-8 h-8 text-teal-500" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {stats.byGrade.map((g) => (
            <button
              key={g.grade}
              onClick={() => onNavigate('students')}
              className="group text-left"
            >
              <div className="h-28 flex flex-col justify-end">
                <div
                  className="w-full rounded-t-lg bg-gradient-to-t from-teal-600 to-cyan-400 group-hover:from-teal-500 group-hover:to-cyan-300 transition-colors relative"
                  style={{ height: `${Math.max((g.count / maxCount) * 100, 6)}%` }}
                >
                  <span className="absolute -top-6 inset-x-0 text-center text-sm font-semibold text-slate-700">
                    {g.count}
                  </span>
                </div>
              </div>
              <p className="text-center text-xs font-medium text-slate-500 mt-2">
                Grade {g.grade}
              </p>
              {g.avg && (
                <p className="text-center text-[11px] text-teal-600 font-medium">
                  avg {(g.avg.total / g.avg.count).toFixed(0)}%
                </p>
              )}
            </button>
          ))}
        </div>
      </div>

      {stats.best && (
        <div className="bg-gradient-to-r from-teal-600 to-cyan-600 rounded-2xl p-6 shadow-sm text-white flex items-center gap-5">
          <div className="w-14 h-14 rounded-full bg-white/15 flex items-center justify-center">
            <Award className="w-7 h-7" />
          </div>
          <div>
            <p className="text-teal-100 text-sm font-medium">Top performer</p>
            <p className="text-xl font-bold">{stats.best.student.full_name}</p>
            <p className="text-teal-100 text-sm">
              Grade {stats.best.student.grade}{stats.best.student.section} · average{' '}
              {stats.best.avg!.toFixed(1)}% ({letterGrade(stats.best.avg!)})
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
