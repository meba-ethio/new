import { useEffect, useMemo, useState } from 'react';
import { ethDate } from '@/lib/ethDate';
import { Bell, CalendarDays, CalendarCheck, Clock, GraduationCap, Users, TrendingUp, Wallet, BookOpen, ClipboardList, FileText, Settings, ShieldCheck, School } from 'lucide-react';
import StudentAvatar from '@/components/StudentAvatar';
import { listRows, type Row } from '@/lib/admin';
import { reportError } from '@/lib/errors';
import { useYear } from '@/lib/year';
import { ROLE_LABEL, canOpen, type Role, type Tab } from '@/lib/permissions';
import type { Profile } from '@/lib/auth';
import type { Attendance, Mark, Student } from '@/lib/types';

/**
 * ONE home page for every role.
 *  - Shared layout:  greeting banner → 4 stat cards → today's timetable | announcements → quick actions
 *  - Role-specific CONTENT: each role only gets the data it is allowed to see (also enforced by RLS).
 */

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const box = 'bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5';
const money = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function localKey(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function ethiopianDate(d: Date): string {
  return `${d.toLocaleDateString(undefined, { weekday: 'long' })}, ${ethDate(d)}`;
}

function greeting(h: number) {
  if (h < 12) return 'እንደምን አደሩ';
  if (h < 18) return 'እንደምን ዋሉ';
  return 'እንደምን አመሹ';
}

function Stat({ icon, label, value, hint, accent }: { icon: React.ReactNode; label: string; value: string; hint?: string; accent: string }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
      <div className="flex items-center gap-4">
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${accent}`}>{icon}</div>
        <div className="min-w-0">
          <p className="text-sm text-slate-500 font-medium">{label}</p>
          <p className="text-2xl font-bold text-slate-900 leading-tight truncate">{value}</p>
          {hint && <p className="text-xs text-slate-400 truncate">{hint}</p>}
        </div>
      </div>
    </div>
  );
}

interface Props {
  profile: Profile;
  students: Student[];
  marks: Mark[];
  attendance: Attendance[];
  onNavigate: (tab: Tab) => void;
}

export default function Home({ profile, students, marks, attendance, onNavigate }: Props) {
  const { allAttendance } = useYear();
  const role: Role = profile.role;
  const [data, setData] = useState<Record<string, Row[]>>({});
  const [loading, setLoading] = useState(true);
  const [childId, setChildId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Each role asks only for the tables it needs; RLS decides which rows come back.
  useEffect(() => {
    const common = ['classes', 'courses', 'teachers', 'class_schedule', 'announcements'];
    const extra: Record<Role, string[]> = {
      admin: ['fees', 'payments', 'payment_submissions', 'staff_members'],
      teacher: ['class_assignments'],
      student: ['fees', 'payments'],
      parent: ['fees', 'payments'],
      staff: [],
    };
    const names = [...common, ...extra[role]];
    let off = false;
    Promise.allSettled(names.map(listRows)).then((res) => {
      if (off) return;
      const out: Record<string, Row[]> = {};
      res.forEach((r, i) => {
        if (r.status === 'fulfilled') out[names[i]] = r.value;
        else reportError(r.reason, `Home.${names[i]}`);
      });
      setData(out);
      setLoading(false);
    });
    return () => { off = true; };
  }, [role]);

  const d = (t: string) => data[t] ?? [];
  const today = localKey(now);
  const dayName = DAYS[now.getDay()];
  const isSchoolDay = dayName !== 'Sun';
  const classLabel = (c?: Row | null) => (c ? `Grade ${c.grade}${c.section}` : '');
  const courseName = (id: unknown) => String(d('courses').find((c) => c.id === id)?.name ?? 'Class');
  const teacherName = (id: unknown) => String(d('teachers').find((t) => t.id === id)?.full_name ?? '');

  // ---- which student(s) / class(es) this user is about -------------------------------------
  const child = role === 'parent' ? students.find((s) => s.id === childId) ?? students[0] ?? null : role === 'student' ? students[0] ?? null : null;
  const childClass = child ? d('classes').find((c) => c.grade === child.grade && c.section === child.section) : undefined;

  const myClasses = useMemo(() => {
    if (role !== 'teacher' || !profile.teacherId) return [];
    const ids = new Set(d('class_assignments').filter((a) => a.teacher_id === profile.teacherId).map((a) => a.class_id));
    return d('classes').filter((c) => ids.has(c.id ?? null) || c.homeroom_teacher_id === profile.teacherId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, role, profile.teacherId]);

  // ---- today's timetable (role scoped) -----------------------------------------------------
  const todays = useMemo(() => {
    let rows = d('class_schedule').filter((s) => s.day === dayName);
    if (role === 'teacher') rows = rows.filter((s) => s.teacher_id === profile.teacherId);
    else if (role === 'student' || role === 'parent') rows = rows.filter((s) => childClass && s.class_id === childClass.id);
    return rows.sort((a, b) => Number(a.period) - Number(b.period));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, dayName, role, profile.teacherId, childClass]);

  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const state = (s: Row) => {
    const a = s.start_time ? String(s.start_time).slice(0, 5) : '';
    const b = s.end_time ? String(s.end_time).slice(0, 5) : '';
    if (a && b && hhmm >= a && hhmm < b) return 'now';
    if (a && hhmm < a) return 'next';
    return a ? 'done' : 'none';
  };
  const nextId = todays.find((s) => state(s) === 'now')?.id ?? todays.find((s) => state(s) === 'next')?.id;

  // ---- announcements (role scoped) ---------------------------------------------------------
  const notes = useMemo(() => {
    let rows = d('announcements');
    if (role === 'teacher') {
      const mine = new Set<unknown>(myClasses.map((c) => c.id));
      rows = rows.filter((n) => n.class_id == null || mine.has(n.class_id) || n.teacher_id === profile.teacherId);
    } else if (role === 'student' || role === 'parent') {
      rows = rows.filter((n) => n.class_id == null || n.class_id === childClass?.id);
    }
    return rows.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, role, myClasses, childClass, profile.teacherId]);

  // ---- stat cards + quick actions per role -------------------------------------------------
  const active = students.filter((s) => s.status === 'active');
  const stats: React.ReactNode[] = [];
  type Action = { tab: Tab; label: string; icon: React.ReactNode };
  let actions: Action[] = [];

  if (role === 'admin') {
    const billed = d('fees').reduce((a, f) => a + Number(f.amount), 0);
    const paid = d('payments').reduce((a, p) => a + Number(p.amount), 0);
    const pending = d('payment_submissions').filter((p) => p.status === 'pending').length;
    const teachers = d('teachers').filter((t) => t.status === 'active').length;
    const staff = d('staff_members').filter((t) => t.status === 'active').length;
    stats.push(
      <Stat key="s" icon={<Users className="w-5 h-5 text-teal-600" />} label="Active students" value={String(active.length)} hint={`${students.length} total`} accent="bg-teal-50 border border-teal-100" />,
      <Stat key="t" icon={<GraduationCap className="w-5 h-5 text-cyan-600" />} label="Teachers" value={String(teachers)} hint={`${staff} other staff`} accent="bg-cyan-50 border border-cyan-100" />,
      <Stat key="f" icon={<Wallet className="w-5 h-5 text-emerald-600" />} label="Fees collected" value={money(paid)} hint={`Outstanding ${money(Math.max(billed - paid, 0))}`} accent="bg-emerald-50 border border-emerald-100" />,
      <Stat key="p" icon={<ShieldCheck className="w-5 h-5 text-amber-600" />} label="Payments to verify" value={String(pending)} hint={pending ? 'Waiting for review' : 'All reviewed'} accent="bg-amber-50 border border-amber-100" />,
    );
    actions = [
      { tab: 'admin', label: 'Admin panel', icon: <Settings className="w-4 h-4" /> },
      { tab: 'students', label: 'Students', icon: <Users className="w-4 h-4" /> },
      { tab: 'dashboard', label: 'Analytics', icon: <TrendingUp className="w-4 h-4" /> },
      { tab: 'reports', label: 'Report cards', icon: <FileText className="w-4 h-4" /> },
    ];
  } else if (role === 'teacher') {
    const classIds = new Set(myClasses.map((c) => `${c.grade}|${c.section}`));
    const myStudents = active.filter((s) => classIds.has(`${s.grade}|${s.section}`));
    const mine = new Set(myStudents.map((s) => s.id));
    const markedToday = new Set(allAttendance.filter((a) => a.date === today && mine.has(a.student_id)).map((a) => `${students.find((s) => s.id === a.student_id)?.grade}|${students.find((s) => s.id === a.student_id)?.section}`));
    const pendingClasses = isSchoolDay ? myClasses.filter((c) => !markedToday.has(`${c.grade}|${c.section}`)).length : null;
    stats.push(
      <Stat key="c" icon={<School className="w-5 h-5 text-teal-600" />} label="My classes" value={String(myClasses.length)} hint={myClasses.map(classLabel).join(', ') || undefined} accent="bg-teal-50 border border-teal-100" />,
      <Stat key="s" icon={<Users className="w-5 h-5 text-cyan-600" />} label="My students" value={String(myStudents.length)} accent="bg-cyan-50 border border-cyan-100" />,
      <Stat key="p" icon={<Clock className="w-5 h-5 text-sky-600" />} label="Periods today" value={isSchoolDay ? String(todays.length) : '—'} accent="bg-sky-50 border border-sky-100" />,
      <Stat key="a" icon={<CalendarCheck className="w-5 h-5 text-amber-600" />} label="Attendance to take" value={pendingClasses === null ? '—' : String(pendingClasses)} hint={pendingClasses === null ? 'No school today' : pendingClasses ? 'Classes not marked yet' : 'All marked'} accent="bg-amber-50 border border-amber-100" />,
    );
    actions = [
      { tab: 'teacher', label: 'My classes & attendance', icon: <CalendarCheck className="w-4 h-4" /> },
      { tab: 'teacher', label: 'Enter grades', icon: <ClipboardList className="w-4 h-4" /> },
      { tab: 'teacher', label: 'Materials & announcements', icon: <BookOpen className="w-4 h-4" /> },
    ];
  } else if (role === 'student' || role === 'parent') {
    const billed = d('fees').filter((f) => f.student_id === child?.id).reduce((a, f) => a + Number(f.amount), 0);
    const paid = d('payments').filter((p) => p.student_id === child?.id).reduce((a, p) => a + Number(p.amount), 0);
    const balance = billed - paid;
    const myMarks = marks.filter((m) => m.student_id === child?.id);
    const myAtt = attendance.filter((a) => a.student_id === child?.id);
    const average = avg(myMarks.map((m) => Number(m.score)));
    const rate = myAtt.length ? (myAtt.filter((a) => a.status !== 'absent').length / myAtt.length) * 100 : null;
    stats.push(
      <Stat key="g" icon={<TrendingUp className="w-5 h-5 text-teal-600" />} label="Average score" value={average !== null ? `${average.toFixed(1)}%` : '—'} accent="bg-teal-50 border border-teal-100" />,
      <Stat key="a" icon={<CalendarCheck className="w-5 h-5 text-sky-600" />} label="Attendance" value={rate !== null ? `${rate.toFixed(0)}%` : '—'} hint={`${myAtt.filter((a) => a.status === 'absent').length} absences`} accent="bg-sky-50 border border-sky-100" />,
      <Stat key="p" icon={<Clock className="w-5 h-5 text-cyan-600" />} label="Periods today" value={isSchoolDay ? String(todays.length) : '—'} accent="bg-cyan-50 border border-cyan-100" />,
      <Stat key="f" icon={<Wallet className="w-5 h-5 text-amber-600" />} label="Fee balance" value={billed ? money(Math.max(balance, 0)) : '—'} hint={!billed ? 'No fees billed' : balance > 0 ? 'Outstanding' : 'Fully paid'} accent="bg-amber-50 border border-amber-100" />,
    );
    const portal: Tab = 'portal';
    actions = [
      { tab: portal, label: 'Grades & report card', icon: <FileText className="w-4 h-4" /> },
      { tab: portal, label: 'Attendance', icon: <CalendarCheck className="w-4 h-4" /> },
      { tab: portal, label: 'Fees & payments', icon: <Wallet className="w-4 h-4" /> },
    ];
  } else {
    // legacy read-only staff
    const average = avg(marks.map((m) => Number(m.score)));
    const rate = attendance.length ? (attendance.filter((a) => a.status !== 'absent').length / attendance.length) * 100 : null;
    stats.push(
      <Stat key="s" icon={<Users className="w-5 h-5 text-teal-600" />} label="Active students" value={String(active.length)} accent="bg-teal-50 border border-teal-100" />,
      <Stat key="g" icon={<TrendingUp className="w-5 h-5 text-cyan-600" />} label="School average" value={average !== null ? `${average.toFixed(1)}%` : '—'} accent="bg-cyan-50 border border-cyan-100" />,
      <Stat key="a" icon={<CalendarCheck className="w-5 h-5 text-sky-600" />} label="Attendance rate" value={rate !== null ? `${rate.toFixed(1)}%` : '—'} accent="bg-sky-50 border border-sky-100" />,
      <Stat key="c" icon={<Clock className="w-5 h-5 text-amber-600" />} label="Periods today" value={isSchoolDay ? String(todays.length) : '—'} accent="bg-amber-50 border border-amber-100" />,
    );
    actions = [
      { tab: 'students', label: 'Students', icon: <Users className="w-4 h-4" /> },
      { tab: 'reports', label: 'Report cards', icon: <FileText className="w-4 h-4" /> },
    ];
  }
  actions = actions.filter((a) => canOpen(role, a.tab));

  const showClassCol = role === 'admin' || role === 'teacher' || role === 'staff';

  return (
    <div className="space-y-6">
      {/* 1 · Greeting banner (same for everyone) */}
      <div className="bg-gradient-to-r from-teal-600 to-cyan-600 rounded-2xl p-6 shadow-sm text-white flex flex-wrap items-center gap-5">
        {child ? <StudentAvatar student={child} className="w-14 h-14 text-base" /> : (
          <div className="w-14 h-14 rounded-full bg-white/15 flex items-center justify-center"><GraduationCap className="w-7 h-7" /></div>
        )}
        <div className="min-w-0 mr-auto">
          <p className="text-teal-100 text-sm font-medium">{greeting(now.getHours())}</p>
          <p className="text-xl font-bold truncate">{profile.name}</p>
          <p className="text-teal-100 text-sm">
            {ROLE_LABEL[role]}
            {role === 'student' && child ? ` · Grade ${child.grade}${child.section}` : ''}
          </p>
        </div>
        <div className="text-right text-sm leading-snug">
          <p className="font-semibold flex items-center justify-end gap-1.5"><CalendarDays className="w-4 h-4" />{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          {ethiopianDate(now) && <p className="text-teal-100">{ethiopianDate(now)}</p>}
          <p className="text-teal-100">{isSchoolDay ? `${todays.length} period${todays.length === 1 ? '' : 's'} today` : 'No classes today'}</p>
        </div>
      </div>

      {/* Parent: pick which child the home page is about */}
      {role === 'parent' && students.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {students.map((s) => (
            <button key={s.id} onClick={() => setChildId(s.id)} className={`px-3 py-2 rounded-lg text-sm font-semibold ${child?.id === s.id ? 'bg-teal-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'}`}>{s.full_name}</button>
          ))}
        </div>
      )}
      {(role === 'student' || role === 'parent') && !child && !loading && (
        <div className={`${box} text-center text-slate-500`}>Your account is not linked to a student record yet. Ask an administrator to link it.</div>
      )}

      {/* 2 · Stat cards (role specific content) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">{stats}</div>

      {/* 3 · Today's timetable | Announcements (same position, role-scoped data) */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className={box}>
          <h2 className="text-lg font-semibold text-slate-900 mb-1 flex items-center gap-2"><Clock className="w-5 h-5 text-teal-600" />Today's timetable</h2>
          <p className="text-sm text-slate-500 mb-4">
            {role === 'teacher' ? 'Your periods' : role === 'admin' || role === 'staff' ? 'All classes' : child ? `Grade ${child.grade}${child.section}` : ''}
          </p>
          {loading ? <p className="text-sm text-slate-400">Loading…</p> : !isSchoolDay ? (
            <p className="text-sm text-slate-500">No classes on Sunday.</p>
          ) : todays.length === 0 ? (
            <p className="text-sm text-slate-500">No periods scheduled for today.</p>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {todays.map((s) => {
                const st = state(s);
                const cls = d('classes').find((c) => c.id === s.class_id);
                return (
                  <li key={String(s.id)} className={`flex items-center gap-3 py-2.5 px-2 rounded-lg ${s.id === nextId ? 'bg-teal-50' : ''} ${st === 'done' ? 'opacity-50' : ''}`}>
                    <span className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 text-slate-600 text-sm font-bold flex items-center justify-center">{String(s.period)}</span>
                    <div className="min-w-0 mr-auto">
                      <p className="text-sm font-semibold text-slate-900 truncate">{courseName(s.course_id)}{showClassCol && cls ? ` · ${classLabel(cls)}` : ''}</p>
                      {!showClassCol && teacherName(s.teacher_id) && <p className="text-xs text-slate-500 truncate">{teacherName(s.teacher_id)}</p>}
                    </div>
                    <span className="text-xs text-slate-500 whitespace-nowrap">{s.start_time ? `${String(s.start_time).slice(0, 5)}${s.end_time ? `–${String(s.end_time).slice(0, 5)}` : ''}` : ''}</span>
                    {s.id === nextId && <span className="text-[11px] font-semibold text-teal-700 bg-teal-100 rounded-full px-2 py-0.5">{st === 'now' ? 'Now' : 'Next'}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className={box}>
          <h2 className="text-lg font-semibold text-slate-900 mb-1 flex items-center gap-2"><Bell className="w-5 h-5 text-teal-600" />Announcements</h2>
          <p className="text-sm text-slate-500 mb-4">Latest news from school</p>
          {loading ? <p className="text-sm text-slate-400">Loading…</p> : notes.length === 0 ? (
            <p className="text-sm text-slate-500">No announcements yet.</p>
          ) : (
            <ul className="space-y-3 max-h-80 overflow-y-auto">
              {notes.map((n) => (
                <li key={String(n.id)} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-900">{String(n.title)}</p>
                    <span className="text-xs text-slate-400 whitespace-nowrap">{ethDate(String(n.created_at).slice(0, 10))}</span>
                  </div>
                  <p className="text-sm text-slate-600 mt-1 line-clamp-3 whitespace-pre-line">{String(n.body)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* 4 · Quick actions */}
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {actions.map((a, i) => (
            <button key={i} onClick={() => onNavigate(a.tab)} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-700 hover:text-teal-700 hover:border-teal-300 shadow-sm transition">
              {a.icon}{a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
