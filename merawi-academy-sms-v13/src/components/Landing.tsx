import { useState } from 'react';
import Logo from '@/components/Logo';
import { BookOpen, CalendarCheck, Check, Copy, GraduationCap, Landmark, LineChart, LogIn, MapPin, Phone, ShieldCheck, UserRound, Users, Wallet } from 'lucide-react';
import { SCHOOL_NAME, DEVELOPER, CONTACT } from '@/lib/brand';
import ThemeToggle from '@/components/ThemeToggle';

const FEATURES = [
  { icon: <BookOpen className="w-5 h-5" />, title: 'Grades & report cards', text: 'Marks for every term, automatic averages and printable report cards.' },
  { icon: <CalendarCheck className="w-5 h-5" />, title: 'Attendance & timetable', text: 'Daily attendance for each class and a clear weekly schedule.' },
  { icon: <Wallet className="w-5 h-5" />, title: 'Fees & payments', text: 'Fee balances, payment proofs, verification and receipts.' },
  { icon: <LineChart className="w-5 h-5" />, title: 'School analytics', text: 'Enrollment, performance and attendance at a glance.' },
];

const ROLES = [
  { icon: <ShieldCheck className="w-5 h-5" />, name: 'Administrator', text: 'Manages students, teachers, fees and every login account.' },
  { icon: <Users className="w-5 h-5" />, name: 'Teacher', text: 'Takes attendance, enters grades and shares materials for own classes.' },
  { icon: <GraduationCap className="w-5 h-5" />, name: 'Student', text: 'Sees own grades, attendance, timetable and fees.' },
  { icon: <UserRound className="w-5 h-5" />, name: 'Parent', text: "Follows each child's progress and submits fee payments." },
];

export default function Landing({ onSignIn }: { onSignIn: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copyAccount() {
    try { await navigator.clipboard.writeText(CONTACT.account); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  }
  const d = 0.02;
  const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${CONTACT.lon - d},${CONTACT.lat - d},${CONTACT.lon + d},${CONTACT.lat + d}&layer=mapnik&marker=${CONTACT.lat},${CONTACT.lon}`;
  const mapLink = `https://www.openstreetmap.org/?mlat=${CONTACT.lat}&mlon=${CONTACT.lon}#map=15/${CONTACT.lat}/${CONTACT.lon}`;
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-3">
          <div className="flex items-center gap-3 mr-auto">
            <Logo className="w-10 h-10" />
            <span className="font-bold text-slate-900">{SCHOOL_NAME}</span>
          </div>
          <nav className="hidden md:flex items-center gap-1 text-sm font-semibold text-slate-600">
            <a href="#home" className="px-3 py-2 rounded-lg hover:bg-slate-100 hover:text-slate-900">Home</a>
            <a href="#features" className="px-3 py-2 rounded-lg hover:bg-slate-100 hover:text-slate-900">Features</a>
            <a href="#who" className="px-3 py-2 rounded-lg hover:bg-slate-100 hover:text-slate-900">Who it's for</a>
            <a href="#contact" className="px-3 py-2 rounded-lg hover:bg-slate-100 hover:text-slate-900">Contact</a>
          </nav>
          <ThemeToggle />
          <button onClick={onSignIn} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold shadow-lg shadow-teal-600/25 transition">
            <LogIn className="w-4 h-4" />Sign in
          </button>
        </div>
      </header>

      <section id="home" className="relative overflow-hidden bg-gradient-to-br from-teal-700 via-teal-600 to-cyan-600 text-white">
        <div className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 w-96 h-96 rounded-full bg-white/10 blur-3xl" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <h1 className="text-3xl sm:text-5xl font-bold leading-tight max-w-2xl">Welcome to {SCHOOL_NAME}</h1>
          <p className="mt-4 text-white/85 text-lg max-w-xl">One place for grades, attendance, fees and announcements, for the school, teachers, students and parents.</p>
          <button onClick={onSignIn} className="mt-8 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-teal-700 text-sm font-bold shadow-lg hover:bg-teal-50 transition">
            <LogIn className="w-4 h-4" />Get started
          </button>
          <p className="mt-4 text-sm text-white/70 max-w-lg">Teachers, students and parents sign in with the phone number registered by the school and the password the school gave them.</p>
        </div>
      </section>

      <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 scroll-mt-16">
        <h2 className="text-2xl font-bold text-slate-900">Everything the school needs</h2>
        <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center mb-3">{f.icon}</div>
              <h3 className="font-semibold text-slate-900">{f.title}</h3>
              <p className="text-sm text-slate-500 mt-1">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="who" className="max-w-6xl mx-auto px-4 sm:px-6 pb-14 scroll-mt-16">
        <h2 className="text-2xl font-bold text-slate-900">Who it's for</h2>
        <p className="text-sm text-slate-500 mt-1">After signing in, everyone lands on their own dashboard.</p>
        <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {ROLES.map((r) => (
            <div key={r.name} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-700 flex items-center justify-center mb-3">{r.icon}</div>
              <h3 className="font-semibold text-slate-900">{r.name}</h3>
              <p className="text-sm text-slate-500 mt-1">{r.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="contact" className="max-w-6xl mx-auto px-4 sm:px-6 pb-14 scroll-mt-16">
        <h2 className="text-2xl font-bold text-slate-900">Contact {SCHOOL_NAME}</h2>
        <div className="mt-6 grid lg:grid-cols-2 gap-4">
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0"><Phone className="w-5 h-5" /></div>
              <div><p className="text-sm text-slate-500">Phone</p><a href={`tel:${CONTACT.phone}`} className="font-semibold text-slate-900 hover:text-teal-700">{CONTACT.phone}</a></div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0"><MapPin className="w-5 h-5" /></div>
              <div><p className="text-sm text-slate-500">Address</p><p className="font-semibold text-slate-900">{CONTACT.address}</p></div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0"><Landmark className="w-5 h-5" /></div>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-500">{CONTACT.bank} account</p>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-slate-900 tracking-wide">{CONTACT.account}</p>
                  <button onClick={copyAccount} className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 px-2 py-1 rounded-lg hover:bg-teal-50">
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}{copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-1">For school fee payments. After paying, sign in and submit your payment proof.</p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-sm overflow-hidden">
            <iframe title={`Map of ${CONTACT.address}`} src={mapSrc} loading="lazy" className="w-full h-72 lg:h-full min-h-[18rem] rounded-xl border-0" />
            <a href={mapLink} target="_blank" rel="noopener noreferrer" className="block text-center text-xs font-semibold text-teal-700 py-2 hover:underline">Open larger map</a>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} {SCHOOL_NAME} · Developed by {DEVELOPER}
      </footer>
    </div>
  );
}
