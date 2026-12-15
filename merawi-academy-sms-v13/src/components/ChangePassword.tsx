import { useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';

const field = 'w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500';

/** A signed-in user chooses a new password for themselves. */
export default function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  function close() { setOpen(false); setPw(''); setAgain(''); setMsg(null); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (pw.length < 8) return setMsg({ ok: false, text: 'Use at least 8 characters.' });
    if (pw !== again) return setMsg({ ok: false, text: 'The two passwords do not match.' });
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: 'Could not change the password. Please sign in again and retry.' });
    setPw(''); setAgain('');
    setMsg({ ok: true, text: 'Password changed. Use the new password next time you sign in.' });
  }

  return (
    <>
      <button onClick={() => setOpen(true)} title="Change password" aria-label="Change password" className="p-2.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"><KeyRound className="w-4 h-4" /></button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form onSubmit={submit} className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Change password</h3>
              <button type="button" onClick={close} aria-label="Close" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button>
            </div>
            <input className={field} type="password" autoComplete="new-password" placeholder="New password (min 8 characters)" value={pw} onChange={(e) => setPw(e.target.value)} required />
            <input className={field} type="password" autoComplete="new-password" placeholder="Repeat new password" value={again} onChange={(e) => setAgain(e.target.value)} required />
            {msg && <p role="status" className={`text-sm rounded-lg px-3 py-2 ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{msg.text}</p>}
            <button disabled={busy} className="w-full py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold disabled:opacity-50">{busy ? 'Saving…' : 'Save new password'}</button>
          </form>
        </div>
      )}
    </>
  );
}
