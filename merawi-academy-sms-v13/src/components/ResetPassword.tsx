import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { finishRecovery } from '@/lib/recovery';
import AuthShell from '@/components/AuthShell';
import { KeyRound } from 'lucide-react';

const field = 'w-full px-3.5 py-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500';

export default function ResetPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== repeat) { setMsg('The two passwords do not match.'); return; }
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    finishRecovery();
    onDone();
  }

  async function cancel() {
    finishRecovery();
    await supabase.auth.signOut();
    onDone();
  }

  return (
    <AuthShell admin={new URLSearchParams(window.location.search).has('admin')}>
      <form onSubmit={submit} className="bg-white rounded-2xl shadow-xl border border-slate-200 p-7 space-y-4">
        <div>
          <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center mb-3"><KeyRound className="w-5 h-5" /></div>
          <h1 className="font-bold text-slate-900 text-xl">Set a new password</h1>
          <p className="text-sm text-slate-500 mt-0.5">Choose a strong password you have not used before.</p>
        </div>
        <input className={field} type="password" placeholder="New password (min 6 characters)" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
        <input className={field} type="password" placeholder="Repeat new password" minLength={6} required value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        {msg && <p className="text-sm text-rose-600">{msg}</p>}
        <button disabled={busy} className="w-full py-3 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-500 disabled:opacity-50">
          {busy ? 'Please wait…' : 'Save new password'}
        </button>
        <button type="button" onClick={cancel} className="w-full text-sm text-slate-500 hover:text-slate-800">Cancel</button>
      </form>
    </AuthShell>
  );
}
