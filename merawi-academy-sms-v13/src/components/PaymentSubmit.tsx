import { useState } from 'react';
import { ethDate } from '@/lib/ethDate';
import { CheckCircle2, Paperclip, Send } from 'lucide-react';
import { ETH_MONTHS } from '@/lib/constants';
import { useYear } from '@/lib/year';
import { saveRow, type Row } from '@/lib/admin';
import { openProof, uploadProof } from '@/lib/files';

const field = 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500';
const money = (v: unknown) => Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const BADGE: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
};
const LABEL: Record<string, string> = { pending: 'Awaiting verification', approved: 'Verified', rejected: 'Rejected' };

interface Props {
  studentId: string;
  submittedBy: string;
  fees: Row[];
  payments: Row[];
  submissions: Row[];
  onChanged: () => void;
  onReceipt: (payment: Row) => void;
}

/** Parent / student: submit proof of payment and follow its verification status. */
export default function PaymentSubmit({ studentId, submittedBy, fees, payments, submissions, onChanged, onReceipt }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const { year: currentYear } = useYear();
  const [f, setF] = useState({ paid_for_month: '', academic_year: '', fee_id: '', amount: '', method: 'bank', reference_no: '', paid_on: new Date().toISOString().slice(0, 10), note: '' });
  const [file, setFile] = useState<File | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const amount = Number(f.amount);
      if (!(amount > 0)) throw new Error('Enter a valid amount.');
      const proof_path = file ? await uploadProof(file) : null;
      await saveRow('payment_submissions', {
        student_id: studentId,
        submitted_by: submittedBy,
        fee_id: f.fee_id || null,
        paid_for_month: f.paid_for_month,
        academic_year: (f.academic_year || currentYear).trim(),
        amount,
        method: f.method,
        reference_no: f.reference_no.trim(),
        paid_on: f.paid_on,
        proof_path,
        note: f.note.trim() || null,
      });
      setF({ ...f, amount: '', reference_no: '', note: '', fee_id: '' });
      setFile(null);
      setOpen(false);
      setOk(true);
      setTimeout(() => setOk(false), 8000);
      onChanged();
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'Could not submit. Please try again.');
    }
    setBusy(false);
  }

  const mine = submissions.filter((s) => s.student_id === studentId).slice().reverse();

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Report a payment</h3>
          <p className="text-xs text-slate-500">Paid at the bank or by mobile money? Send the reference so the school can verify it and issue your receipt.</p>
        </div>
        <button onClick={() => setOpen(!open)} className="px-3 py-2 rounded-lg text-sm font-semibold text-white bg-teal-600 hover:bg-teal-500 flex items-center gap-2"><Send className="w-4 h-4" />{open ? 'Close' : 'Submit proof'}</button>
      </div>
      {ok && (
        <div role="status" className="flex items-start gap-2 text-sm bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg px-3 py-2.5">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span><b>Submitted successfully.</b> The school administrator will check your payment. You will get a notification here when it is verified, and your receipt will appear below.</span>
        </div>
      )}

      {open && (
        <form onSubmit={submit} className="grid sm:grid-cols-2 gap-3">
          <label className="text-sm font-medium text-slate-700">Fee (optional)
            <select className={field} value={f.fee_id} onChange={(e) => setF({ ...f, fee_id: e.target.value })}>
              <option value="">General / not sure</option>
              {fees.map((x) => <option key={String(x.id)} value={String(x.id)}>{String(x.title)}{x.term ? ` · ${String(x.term)}` : ''} — {money(x.amount)}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Month paid for
            <select className={field} required value={f.paid_for_month} onChange={(e) => setF({ ...f, paid_for_month: e.target.value })}>
              <option value="">Choose month…</option>
              {ETH_MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Academic year
            <input className={field} required value={f.academic_year || currentYear} onChange={(e) => setF({ ...f, academic_year: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Amount paid
            <input className={field} type="number" min="0.01" step="0.01" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Payment method
            <select className={field} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
              <option value="bank">Bank transfer / deposit</option>
              <option value="mobile">Mobile money</option>
              <option value="cash">Cash (paid at school)</option>
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Date paid
            <input className={field} type="date" required max={new Date().toISOString().slice(0, 10)} value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} />
            {f.paid_on && <span className="block text-xs text-teal-700 mt-1">{ethDate(f.paid_on)} (Ethiopian calendar)</span>}
          </label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Reference / transaction number
            <input className={field} required minLength={3} value={f.reference_no} onChange={(e) => setF({ ...f, reference_no: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Note (optional)
            <input className={field} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2 flex items-center gap-2">
            <Paperclip className="w-4 h-4 text-slate-400" />
            <input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
            <span className="text-xs text-slate-400">Photo of the slip / screenshot, max 5 MB</span>
          </label>
          {err && <p className="sm:col-span-2 text-sm text-rose-600">{err}</p>}
          <button disabled={busy} className="sm:col-span-2 py-2.5 rounded-lg bg-teal-600 text-white text-sm font-semibold hover:bg-teal-500 disabled:opacity-50">{busy ? 'Submitting…' : 'Send for verification'}</button>
        </form>
      )}

      <div>
        <h4 className="text-sm font-semibold mb-2">My submissions</h4>
        {mine.map((s) => {
          const pay = payments.find((p) => p.id === s.payment_id);
          return (
            <div key={String(s.id)} className="py-2 border-b border-slate-50 text-sm space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{ethDate(s.paid_on)} · {money(s.amount)}{s.paid_for_month ? ` · ${String(s.paid_for_month)} ${String(s.academic_year)}` : ''} · ref {String(s.reference_no)}</span>
                <span className={`px-2 py-0.5 rounded border text-xs font-semibold ${BADGE[String(s.status)]}`}>{LABEL[String(s.status)]}</span>
              </div>
              <div className="flex gap-3 text-xs">
                {s.proof_path && <button className="text-teal-700 hover:underline" onClick={() => openProof(String(s.proof_path)).catch(() => setErr('Could not open the proof file.'))}>View proof</button>}
                {pay && <button className="text-teal-700 hover:underline" onClick={() => onReceipt(pay)}>Print receipt {String(pay.receipt_no)}</button>}
              </div>
              {s.status === 'rejected' && s.review_note && <p className="text-xs text-rose-600">Reason: {String(s.review_note)}</p>}
            </div>
          );
        })}
        {mine.length === 0 && <p className="text-sm text-slate-400">No submissions yet.</p>}
      </div>
    </div>
  );
}
