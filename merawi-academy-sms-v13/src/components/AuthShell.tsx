import { BookOpen, CalendarCheck, LineChart, ShieldCheck, Users, Wallet } from 'lucide-react';
import Logo from '@/components/Logo';
import { SCHOOL_NAME, DEVELOPER } from '@/lib/brand';
import ThemeToggle from '@/components/ThemeToggle';

/** Shared split-screen frame for Login, Admin login and Reset password. */
export default function AuthShell({ admin = false, children }: { admin?: boolean; children: React.ReactNode }) {
  const points = admin
    ? [
        { icon: <Users className="w-5 h-5" />, text: 'Students, teachers and staff in one place' },
        { icon: <Wallet className="w-5 h-5" />, text: 'Fees, payments and payroll control' },
        { icon: <LineChart className="w-5 h-5" />, text: 'School-wide reports and audit log' },
      ]
    : [
        { icon: <BookOpen className="w-5 h-5" />, text: 'Grades, report cards and learning materials' },
        { icon: <CalendarCheck className="w-5 h-5" />, text: 'Attendance and class timetable' },
        { icon: <Wallet className="w-5 h-5" />, text: 'Fees, payments and announcements' },
      ];
  const bg = admin ? 'from-slate-900 via-slate-800 to-indigo-900' : 'from-teal-700 via-teal-600 to-cyan-600';

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50">
      {/* brand panel */}
      <aside className={`relative overflow-hidden bg-gradient-to-br ${bg} text-white px-8 py-8 lg:py-12 flex flex-col justify-between`}>
        <div className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 w-96 h-96 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute top-1/2 right-10 w-40 h-40 rounded-full border border-white/10" />
        <div className="relative flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-white flex items-center justify-center shadow-md p-1">
            <Logo className="w-10 h-10" />
          </div>
          <div className="leading-tight">
            <p className="font-bold text-lg tracking-wide">{SCHOOL_NAME}</p>
            <p className="text-xs text-white/70">Student Management System</p>
          </div>
        </div>

        <div className="relative hidden lg:block max-w-md">
          {admin && <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/10 ring-1 ring-white/20 rounded-full px-3 py-1 mb-5"><ShieldCheck className="w-3.5 h-3.5" />Administrator access</span>}
          <h2 className="text-4xl font-bold leading-tight">{admin ? 'Manage the whole school, securely.' : 'Welcome back to your school.'}</h2>
          <p className="mt-3 text-white/80">{admin ? 'This page is only for school administrators.' : 'Sign in to see your grades, attendance, timetable and announcements.'}</p>
          <ul className="mt-8 space-y-4">
            {points.map((p, i) => (
              <li key={i} className="flex items-center gap-3 text-white/90">
                <span className="w-9 h-9 rounded-lg bg-white/10 ring-1 ring-white/15 flex items-center justify-center shrink-0">{p.icon}</span>
                <span className="text-sm">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative hidden lg:block text-xs text-white/60">© {new Date().getFullYear()} {SCHOOL_NAME}</p>
      </aside>

      {/* form panel */}
      <main className="relative flex items-center justify-center p-5 sm:p-8">
        <div className="absolute top-3 right-3"><ThemeToggle /></div>
        <div className="w-full max-w-sm">
          {children}
          <p className="mt-6 text-center text-[11px] text-slate-400">Developed by {DEVELOPER}</p>
        </div>
      </main>
    </div>
  );
}
