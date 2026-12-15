import { useCallback, useEffect, useMemo, useState } from 'react';
import Logo from '@/components/Logo';
import Home from '@/components/Home';
import Dashboard from '@/components/Dashboard';
import StudentList from '@/components/StudentList';
import GradeEntry from '@/components/GradeEntry';
import AttendanceTracker from '@/components/AttendanceTracker';
import ReportCardView from '@/components/ReportCard';
import StudentForm from '@/components/StudentForm';
import AdminPanel from '@/components/AdminPanel';
import TeacherPortal from '@/components/TeacherPortal';
import FamilyPortal from '@/components/FamilyPortal';
import ErrorBoundary from '@/components/ErrorBoundary';
import { logEvent } from '@/lib/errors';
import NotificationBell from '@/components/NotificationBell';
import Login from '@/components/Login';
import Landing from '@/components/Landing';
import ResetPassword from '@/components/ResetPassword';
import ThemeToggle from '@/components/ThemeToggle';
import ChangePassword from '@/components/ChangePassword';
import { isRecovering } from '@/lib/recovery';
import { useAuth, type Profile } from '@/lib/auth';
import { canOpen, can, homeTab, ROLE_LABEL, type Tab } from '@/lib/permissions';
import { SCHOOL_NAME, DEVELOPER } from '@/lib/brand';
import { useIdleLogout } from '@/lib/useIdleLogout';
import { supabase } from '@/lib/supabase';
import { removePhoto, uploadPhoto } from '@/lib/photos';
import { YearContext } from '@/lib/year';
import {
  createStudent,
  deleteStudent,
  fetchAttendance,
  fetchCurrentYear,
  fetchMarks,
  fetchReportRemarks,
  fetchStudents,
  fetchSubjects,
  updateStudent,
} from '@/lib/api';
import type { Attendance, Mark, ReportRemark, Student, StudentInput } from '@/lib/types';
import { GraduationCap, LayoutDashboard, Users, ClipboardList, CalendarCheck, FileText, Settings, BookOpen, LogOut, Home as HomeIcon } from 'lucide-react';

const NAV: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Home', icon: <HomeIcon className="w-4 h-4" /> },
  { id: 'dashboard', label: 'Analytics', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'students', label: 'Students', icon: <Users className="w-4 h-4" /> },
  { id: 'marks', label: 'Grades', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'attendance', label: 'Attendance', icon: <CalendarCheck className="w-4 h-4" /> },
  { id: 'reports', label: 'Reports', icon: <FileText className="w-4 h-4" /> },
  { id: 'portal', label: 'Student / Parent', icon: <GraduationCap className="w-4 h-4" /> },
  { id: 'teacher', label: 'Teacher', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'admin', label: 'Admin', icon: <Settings className="w-4 h-4" /> },
];

function Main({ profile, onSignOut }: { profile: Profile; onSignOut: () => void }) {
  const [requestedTab, setTab] = useState<Tab>(homeTab(profile.role));
  // Never render a page the role may not open, even if some code path asks for it.
  const tab: Tab = canOpen(profile.role, requestedTab) ? requestedTab : homeTab(profile.role);
  const visible = NAV.filter((n) => canOpen(profile.role, n.id));

  // sign out automatically after 30 minutes without activity
  useIdleLogout(30, () => { logEvent('LOGOUT', 'Signed out after 30 minutes of inactivity'); onSignOut(); });
  const [students, setStudents] = useState<Student[]>([]);
  const [allMarks, setMarks] = useState<Mark[]>([]);
  const [allAttendance, setAttendance] = useState<Attendance[]>([]);
  const [allRemarks, setRemarks] = useState<ReportRemark[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [currentYear, setCurrentYear] = useState('');
  const [pickedYear, setPickedYear] = useState<string | null>(null);
  const year = pickedYear ?? currentYear;
  const marks = useMemo(() => allMarks.filter((m) => m.academic_year === year), [allMarks, year]);
  const attendance = useMemo(() => allAttendance.filter((a) => a.academic_year === year), [allAttendance, year]);
  const remarks = useMemo(() => allRemarks.filter((r) => r.academic_year === year), [allRemarks, year]);
  const years = useMemo(
    () => Array.from(new Set([currentYear, ...[...allMarks, ...allAttendance, ...allRemarks].map((x) => x.academic_year)])).filter(Boolean).sort().reverse(),
    [currentYear, allMarks, allAttendance, allRemarks]
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Student | null>(null);
  const [reportStudentId, setReportStudentId] = useState<string | null>(null);

  useEffect(() => {
    if (sessionStorage.getItem('login-logged')) return;
    sessionStorage.setItem('login-logged', '1');
    logEvent('LOGIN');
  }, []);

  const load = useCallback(async () => {
    try {
      const [s, m, a, r, y, c] = await Promise.all([fetchStudents(), fetchMarks(), fetchAttendance(), fetchReportRemarks(), fetchCurrentYear(), fetchSubjects()]);
      setSubjects(c);
      setCurrentYear(y);
      setStudents(s);
      setMarks(m);
      setAttendance(a);
      setRemarks(r);
      setLoadError(null);
    } catch {
      setLoadError('Could not load data. Please refresh the page.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSubmit(input: StudentInput, newPhoto: Blob | null) {
    const oldPath = editing?.photo_path;
    const uploaded = newPhoto ? await uploadPhoto(newPhoto) : null;
    const values = uploaded ? { ...input, photo_path: uploaded } : input;
    try {
      if (editing) await updateStudent(editing.id, values);
      else await createStudent(values);
    } catch (err) {
      await removePhoto(uploaded);
      throw err;
    }
    if (oldPath && oldPath !== values.photo_path) await removePhoto(oldPath);
    setEditing(null);
    setFormOpen(false);
    await load();
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    await deleteStudent(confirmDelete.id);
    await removePhoto(confirmDelete.photo_path);
    setConfirmDelete(null);
    await load();
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-3 mr-auto whitespace-nowrap">
            <Logo className="w-10 h-10" />
            <div className="leading-tight">
              <h1 className="font-bold text-slate-900">{SCHOOL_NAME}</h1>
              <p className="text-xs text-slate-500 hidden sm:block lg:hidden">Student Management System</p>
            </div>
          </div>
          {visible.length > 1 && <nav className="order-last lg:order-none w-full lg:w-auto overflow-x-auto flex items-center gap-1 bg-slate-100 rounded-xl p-1">
            {visible.map((n) => (
              <button
                key={n.id}
                onClick={() => setTab(n.id)}
                title={n.label}
                aria-label={n.label}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                  tab === n.id
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {n.icon}
                <span className="hidden sm:inline lg:hidden xl:inline">{n.label}</span>
              </button>
            ))}
          </nav>}
          <span className="hidden md:flex flex-col items-end leading-tight mr-1"><span className="text-xs font-semibold text-slate-700 max-w-[140px] truncate">{profile.name}</span><span className="text-[11px] text-teal-700 font-semibold">{ROLE_LABEL[profile.role]}</span></span>
          <ThemeToggle />
          {profile.role === 'admin' && <ChangePassword />}
          <NotificationBell />
          <button onClick={onSignOut} title={`Sign out (${profile.name})`} aria-label="Sign out" className="p-2.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"><LogOut className="w-4 h-4" /></button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        <YearContext.Provider value={{ year, past: year !== currentYear, allAttendance, subjects }}>
        {!loading && !loadError && tab !== 'admin' && (
          <label className="flex items-center justify-end gap-2 mb-4 text-sm text-slate-600 print:hidden">
            የትምህርት ዘመን
            <select value={year} onChange={(e) => setPickedYear(e.target.value === currentYear ? null : e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
              {years.map((y) => <option key={y} value={y}>{y}{y === currentYear ? ' (current)' : ''}</option>)}
            </select>
          </label>
        )}
        <ErrorBoundary key={tab === 'admin' ? tab : `${tab}:${year}`} label={`tab:${tab}`}>
        {loading ? (
          <div className="flex items-center justify-center py-32">
            <div className="w-10 h-10 border-4 border-teal-200 border-t-teal-600 rounded-full animate-spin" />
          </div>
        ) : loadError ? (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-5 py-4 text-sm">
            {loadError}
          </div>
        ) : tab === 'home' ? (
          <Home profile={profile} students={students} marks={marks} attendance={attendance} onNavigate={setTab} />
        ) : tab === 'portal' && (profile.role === 'student' || profile.role === 'parent') ? (
          <FamilyPortal role={profile.role} userId={profile.id} students={students} marks={marks} attendance={attendance} remarks={remarks} />
        ) : tab === 'dashboard' ? (
          <Dashboard students={students} marks={marks} attendance={attendance} onNavigate={setTab} />
        ) : tab === 'students' ? (
          <StudentList
            readOnly={!can.manageStudents(profile.role)}
            students={students}
            marks={marks}
            onAdd={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            onEdit={(s) => {
              setEditing(s);
              setFormOpen(true);
            }}
            onDelete={(s) => {
              setConfirmDelete(s);
            }}
            onReport={(s) => {
              setReportStudentId(s.id);
              setTab('reports');
            }}
          />
        ) : tab === 'marks' && canOpen(profile.role, 'marks') ? (
          <GradeEntry students={students} marks={marks} onDataChanged={load} />
        ) : tab === 'attendance' && canOpen(profile.role, 'attendance') ? (
          <AttendanceTracker students={students} attendance={attendance} onDataChanged={load} />
        ) : tab === 'teacher' && canOpen(profile.role, 'teacher') ? (
          <TeacherPortal fixedTeacherId={profile.role === 'teacher' ? profile.teacherId ?? '' : null} students={students} marks={marks} attendance={attendance} onDataChanged={load} />
        ) : tab === 'admin' && can.openAdminPanel(profile.role) ? (
          <AdminPanel currentUserId={profile.id} onDataChanged={load} />
        ) : (
          <ReportCardView
            students={students}
            marks={marks}
            attendance={attendance}
            remarks={remarks}
            selectedId={reportStudentId}
            onSelect={setReportStudentId}
            onRemarksChanged={load}
            readOnly={!can.editReportRemarks(profile.role)}
          />
        )}
        </ErrorBoundary>
        </YearContext.Provider>
      </main>
      <footer className="max-w-6xl mx-auto px-4 sm:px-6 py-6 text-center text-xs text-slate-400 print:hidden">
        © {new Date().getFullYear()} {SCHOOL_NAME} · Developed by {DEVELOPER}
      </footer>

      {formOpen && (
        <StudentForm
          initial={editing}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
          onSubmit={handleSubmit}
        />
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-2">Delete student?</h3>
            <p className="text-sm text-slate-600 mb-1">
              This will permanently remove <span className="font-semibold">{confirmDelete.full_name}</span> and all
              of their recorded marks.
            </p>
            <p className="text-xs text-slate-400 mb-5">This action cannot be undone.</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2.5 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 transition"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const { session, profile, loading, profileError } = useAuth();
  const [, setResetDone] = useState(false);
  // Signed-out visitors first see the public home page; "Sign in" opens the login page.
  const [screen, setScreen] = useState<'landing' | 'login'>(() => (window.location.search.includes('admin') || window.location.hash === '#signin' ? 'login' : 'landing'));
  const goLogin = () => { window.history.replaceState(null, '', window.location.pathname); setScreen('login'); };
  const goHome = () => { window.history.replaceState(null, '', window.location.pathname); setScreen('landing'); };
  const signOut = async () => { sessionStorage.removeItem('login-logged'); await supabase.auth.signOut(); setScreen('landing'); };
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-10 h-10 border-4 border-teal-200 border-t-teal-600 rounded-full animate-spin" />
      </div>
    );
  }
  if (!session) return screen === 'landing' ? <Landing onSignIn={goLogin} /> : <Login onBack={goHome} />;
  if (isRecovering()) return <ResetPassword onDone={() => setResetDone(true)} />;
  if (!profile) return <Login noAccess onSignOut={signOut} email={session.user.email ?? ''} confirmed={!!session.user.email_confirmed_at} reason={profileError} />;
  // Every role signs in here and lands on its own dashboard (see lib/permissions.ts).
  return <Main profile={profile} onSignOut={signOut} />;
}
