import { useCallback, useEffect, useState } from 'react';
import { ethDate, ethDateTime } from '@/lib/ethDate';
import { Check, Eye, Printer, X } from 'lucide-react';
import { listRows, type Row } from '@/lib/admin';
import { supabase } from '@/lib/supabase';
import { openProof } from '@/lib/files';
import { printReceipt } from '@/lib/receipt';
import { friendlyError, reportError } from '@/lib/errors';

const box = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-5';
const money = (v: unknown) => Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
type Filter = 'pending' | 'approved' | 'rejected';

/** Admin: verify payment proofs submitted by parents/students, and issue receipts. */
export default function PaymentVerification() {
  const [rows, setRows] = useState<Row[]>([]);
  const [data, setData] = useState<Record<string, Row[]>>({});
  const [filter, setFilter] = useState<Filter>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const names = ['payment_submissions', 'students', 'fees', 'payments'];
      const res = await Promise.all(names.map(listRows));
      setRows(res[0]);
      setData(Object.fromEntries(names.slice(1).map((n, i) => [n, res[i + 1]])));
      setError(null);
    } catch (e) {
      reportError(e, 'PaymentVerification.load');
      setError('Could not load submissions. Make sure the latest database migration has been applied.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const d = (t: string) => data[t] ?? [];
  const student = (id: unknown) => d('students').find((s) => s.id === id);
  const counts = { pending: 0, approved: 0, rejected: 0 } as Record<Filter, number>;
  rows.forEach((r) => { counts[r.status as Filter]++; });
  const shown = rows.filter((r) => r.status === filter).slice().reverse();

  async function review(id: string, approve: boolean, note?: string) {
    setBusyId(id);
    setError(null);
    const { error: e } = await supabase.rpc('review_payment_submission', { sub_id: id, approve, note: note ?? null });
    if (e) setError(friendlyError(e, 'Could not complete the review. Please try again.'));
    setRejecting(null);
    setReason('');
    setBusyId(null);
    await load();
  }

  function receipt(paymentId: unknown) {
    const p = d('payments').find((x) => x.id === paymentId);
    if (!p) return;
    const s = student(p.student_id);
    const billed = d('fees').filter((f) => f.student_id === p.student_id).reduce((a, f) => a + Number(f.amount), 0);
    const paidTotal = d('payments').filter((x) => x.student_id === p.student_id).reduce((a, x) => a + Number(x.amount), 0);
    printReceipt({ payment: p, fee: d('fees').find((f) => f.id === p.fee_id), studentName: String(s?.full_name ?? ''), className: s ? `Grade ${s.grade}${s.section}` : '', billed, paidTotal });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(['pending', 'approved', 'rejected'] as Filter[]).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`px-3 py-2 rounded-lg text-sm font-semibold capitalize ${filter === f ? 'bg-teal-600 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>
            {f === 'approved' ? 'Verified' : f} ({counts[f]})
          </button>
        ))}
      </div>
      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-5 py-4 text-sm">{error}</div>}
      <div className={box}>
        {shown.map((r) => {
          const s = student(r.student_id);
          const fee = d('fees').find((f) => f.id === r.fee_id);
          const id = String(r.id);
          return (
            <div key={id} className="py-3 border-b border-slate-50 text-sm space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{String(s?.full_name ?? '—')} <span className="text-slate-400 font-normal">· Grade {String(s?.grade ?? '')}{String(s?.section ?? '')}</span></p>
                  <p className="text-slate-600">{money(r.amount)} · {String(r.method)} · ref <b>{String(r.reference_no)}</b> · paid {ethDate(r.paid_on)}</p>
                  <p className="text-xs text-slate-400">{fee ? `For ${String(fee.title)}` : 'General payment'}{r.paid_for_month ? ` · ${String(r.paid_for_month)}, academic year ${String(r.academic_year)}` : ''} · submitted {ethDateTime(r.created_at)}</p>
                  {r.note && <p className="text-xs text-slate-500">Note: {String(r.note)}</p>}
                  {r.review_note && <p className="text-xs text-slate-500">Review note: {String(r.review_note)}</p>}
                </div>
                <div className="flex items-center gap-1">
                  {r.proof_path && <button onClick={() => openProof(String(r.proof_path)).catch(() => setError('Could not open the proof file.'))} className="px-2.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50 flex items-center gap-1"><Eye className="w-3.5 h-3.5" />Proof</button>}
                  {r.status === 'approved' && r.payment_id && <button onClick={() => receipt(r.payment_id)} className="px-2.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50 flex items-center gap-1"><Printer className="w-3.5 h-3.5" />Receipt</button>}
                  {r.status === 'pending' && (
                    <>
                      <button disabled={busyId === id} onClick={() => review(id, true)} className="px-3 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 flex items-center gap-1"><Check className="w-3.5 h-3.5" />Verify</button>
                      <button disabled={busyId === id} onClick={() => setRejecting(rejecting === id ? null : id)} className="px-3 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-50 flex items-center gap-1"><X className="w-3.5 h-3.5" />Reject</button>
                    </>
                  )}
                </div>
              </div>
              {rejecting === id && (
                <div className="flex gap-2">
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (shown to the parent)" className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                  <button onClick={() => review(id, false, reason)} className="px-3 py-2 rounded-lg text-sm font-semibold text-white bg-rose-600">Confirm reject</button>
                </div>
              )}
            </div>
          );
        })}
        {shown.length === 0 && <p className="text-sm text-slate-400 py-6 text-center">Nothing here.</p>}
      </div>
    </div>
  );
}
