import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Download, Info, RefreshCw, ShieldAlert, TriangleAlert } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { friendlyError, logEvent } from '@/lib/errors';

const box = 'bg-white rounded-2xl border border-slate-200 shadow-sm';
const PAGE = 50;
const ACTION_STYLE: Record<string, string> = {
  INSERT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  UPDATE: 'bg-sky-50 text-sky-700 border-sky-200',
  DELETE: 'bg-rose-50 text-rose-700 border-rose-200',
};
const LABEL: Record<string, string> = {
  students: 'Students', marks: 'Grades', attendance: 'Attendance', report_remarks: 'Report remarks', departments: 'Departments',
  teachers: 'Teachers', classes: 'Classes', courses: 'Courses', class_assignments: 'Assignments', class_schedule: 'Schedule',
  app_users: 'User accounts', school_settings: 'Settings', materials: 'Materials', announcements: 'Announcements', fees: 'Fees',
  payments: 'Payments', payment_submissions: 'Payment proofs', parent_students: 'Parent links', transport_routes: 'Transport routes',
  student_transport: 'Student transport', staff_members: 'Staff', payroll: 'Payroll',
};

interface Entry {
  id: number; created_at: string; actor_name: string | null; actor_email: string | null; actor_role: string | null;
  action: string; table_name: string | null; record_id: string | null;
  old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; detail: string | null;
}
interface ErrRow { id: number; created_at: string; user_email: string | null; user_role: string | null; message: string; stack: string | null; context: string | null; url: string | null; resolved: boolean }

const show = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function ActivityTab() {
  const [rows, setRows] = useState<Entry[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [table, setTable] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const query = useCallback((range: [number, number]) => {
    let r = supabase.from('audit_log').select('*').order('created_at', { ascending: false }).range(range[0], range[1]);
    if (table) r = r.eq('table_name', table);
    if (action) r = r.eq('action', action);
    if (from) r = r.gte('created_at', new Date(from).toISOString());
    if (to) r = r.lt('created_at', new Date(new Date(to).getTime() + 86400000).toISOString());
    if (q.trim()) { const s = q.trim().replace(/[%,()]/g, ''); r = r.or(`actor_name.ilike.%${s}%,actor_email.ilike.%${s}%,record_id.ilike.%${s}%,detail.ilike.%${s}%`); }
    return r;
  }, [table, action, from, to, q]);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: e } = await query([page * PAGE, page * PAGE + PAGE]);
    if (e) setError(friendlyError(e, 'Could not load the audit log. Make sure the latest database migration has been applied.'));
    else { setError(null); setRows((data ?? []).slice(0, PAGE) as Entry[]); setMore((data ?? []).length > PAGE); }
    setLoading(false);
  }, [query, page]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(0); }, [table, action, from, to, q]);

  async function exportCsv() {
    const { data, error: e } = await query([0, 4999]);
    if (e) { setError(friendlyError(e)); return; }
    const head = ['time', 'user', 'email', 'role', 'action', 'table', 'record', 'old', 'new', 'detail'];
    const esc = (v: unknown) => `"${show(v === null ? '' : v).replace(/"/g, '""')}"`;
    const lines = (data as Entry[]).map((r) => [r.created_at, r.actor_name, r.actor_email, r.actor_role, r.action, r.table_name, r.record_id, r.old_data, r.new_data, r.detail].map(esc).join(','));
    const url = URL.createObjectURL(new Blob(['\ufeff' + [head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
    logEvent('EXPORT', `Audit log CSV (${(data ?? []).length} rows)`);
  }

  const input = 'px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500';
  return (
    <div className="space-y-4">
      <div className={`${box} p-4 flex flex-wrap items-end gap-3`}>
        <input className={`${input} w-52`} placeholder="Search user, email, record…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={input} value={table} onChange={(e) => setTable(e.target.value)}>
          <option value="">All areas</option>
          {Object.entries(LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className={input} value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {['INSERT', 'UPDATE', 'DELETE', 'LOGIN', 'EXPORT'].map((a) => <option key={a}>{a}</option>)}
        </select>
        <label className="text-xs text-slate-500">From<input type="date" className={`${input} block`} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs text-slate-500">To<input type="date" className={`${input} block`} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button onClick={load} aria-label="Refresh" className="p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
        <button onClick={exportCsv} className="px-3 py-2.5 rounded-lg text-sm font-semibold border border-slate-200 hover:bg-slate-50 flex items-center gap-2"><Download className="w-4 h-4" />CSV</button>
      </div>
      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-5 py-4 text-sm">{error}</div>}
      <div className={`${box} divide-y divide-slate-50`}>
        {rows.map((r) => {
          const changed = Object.keys(r.new_data ?? r.old_data ?? {});
          const isOpen = open === r.id;
          return (
            <div key={r.id} className="px-4 py-3 text-sm">
              <button className="w-full flex items-center gap-3 text-left" onClick={() => setOpen(isOpen ? null : r.id)}>
                {isOpen ? <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
                <span className={`px-2 py-0.5 rounded border text-xs font-semibold shrink-0 ${ACTION_STYLE[r.action] ?? 'bg-slate-50 text-slate-600 border-slate-200'}`}>{r.action}</span>
                <span className="font-medium shrink-0">{r.table_name ? LABEL[r.table_name] ?? r.table_name : '—'}</span>
                <span className="text-slate-500 truncate">{r.detail ?? (r.action === 'UPDATE' ? `changed ${changed.join(', ')}` : '')}</span>
                <span className="ml-auto text-xs text-slate-400 text-right shrink-0">{r.actor_name ?? 'system'}{r.actor_role ? ` (${r.actor_role})` : ''}<br />{new Date(r.created_at).toLocaleString()}</span>
              </button>
              {isOpen && (
                <div className="mt-3 ml-7 overflow-x-auto">
                  <p className="text-xs text-slate-400 mb-2">{r.actor_email ?? ''} · record {r.record_id ?? '—'}</p>
                  <table className="text-xs w-full">
                    <thead><tr className="text-left text-slate-500"><th className="pr-4 py-1">Field</th><th className="pr-4">Before</th><th>After</th></tr></thead>
                    <tbody>
                      {changed.map((k) => (
                        <tr key={k} className="border-t border-slate-50 align-top">
                          <td className="pr-4 py-1 font-medium">{k}</td>
                          <td className="pr-4 text-rose-700 break-all">{r.action === 'INSERT' ? '' : show(r.old_data?.[k])}</td>
                          <td className="text-emerald-700 break-all">{r.action === 'DELETE' ? '' : show(r.new_data?.[k])}</td>
                        </tr>
                      ))}
                      {changed.length === 0 && <tr><td colSpan={3} className="py-2 text-slate-400">No field details.</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
        {rows.length === 0 && !loading && <p className="text-center text-slate-400 py-10 text-sm">No activity matches these filters.</p>}
      </div>
      <div className="flex justify-between items-center text-sm">
        <button disabled={page === 0} onClick={() => setPage(page - 1)} className="px-3 py-2 rounded-lg border border-slate-200 disabled:opacity-40">Newer</button>
        <span className="text-slate-400">Page {page + 1}</span>
        <button disabled={!more} onClick={() => setPage(page + 1)} className="px-3 py-2 rounded-lg border border-slate-200 disabled:opacity-40">Older</button>
      </div>
    </div>
  );
}

function ErrorsTab() {
  const [rows, setRows] = useState<ErrRow[]>([]);
  const [showResolved, setShowResolved] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('client_errors').select('*').order('created_at', { ascending: false }).limit(200);
    if (e) setError(friendlyError(e, 'Could not load the error log. Make sure the latest database migration has been applied.'));
    else { setError(null); setRows((data ?? []) as ErrRow[]); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const list = useMemo(() => rows.filter((r) => showResolved || !r.resolved), [rows, showResolved]);
  async function resolve(r: ErrRow) {
    const { error: e } = await supabase.from('client_errors').update({ resolved: !r.resolved }).eq('id', r.id);
    if (e) setError(friendlyError(e)); else load();
  }
  async function clearResolved() {
    if (!window.confirm('Delete all resolved errors?')) return;
    const { error: e } = await supabase.from('client_errors').delete().eq('resolved', true);
    if (e) setError(friendlyError(e)); else load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />Show resolved</label>
        <button onClick={load} className="px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center gap-2"><RefreshCw className="w-4 h-4" />Refresh</button>
        <button onClick={clearResolved} className="px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50">Clear resolved</button>
      </div>
      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-5 py-4 text-sm">{error}</div>}
      <div className={`${box} divide-y divide-slate-50`}>
        {list.map((r) => (
          <div key={r.id} className={`px-4 py-3 text-sm ${r.resolved ? 'opacity-60' : ''}`}>
            <div className="flex items-start justify-between gap-3">
              <button className="text-left min-w-0" onClick={() => setOpen(open === r.id ? null : r.id)}>
                <p className="font-medium text-rose-700 break-words">{r.message}</p>
                <p className="text-xs text-slate-400">{new Date(r.created_at).toLocaleString()} · {r.user_email ?? 'unknown'}{r.user_role ? ` (${r.user_role})` : ''}{r.context ? ` · ${r.context}` : ''}</p>
              </button>
              <button onClick={() => resolve(r)} className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50 shrink-0">{r.resolved ? 'Reopen' : 'Mark resolved'}</button>
            </div>
            {open === r.id && r.stack && <pre className="mt-2 text-[11px] bg-slate-50 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap">{r.stack}</pre>}
          </div>
        ))}
        {list.length === 0 && <p className="text-center text-slate-400 py-10 text-sm">No errors reported. 🎉</p>}
      </div>
    </div>
  );
}


interface Check { check_name: string; status: 'ok' | 'warn' | 'fail' | 'info'; detail: string }
const CHECK_STYLE = {
  ok: ['text-emerald-600', CheckCircle2], warn: ['text-amber-600', TriangleAlert], fail: ['text-rose-600', ShieldAlert], info: ['text-sky-600', Info],
} as const;

function SecurityTab() {
  const [rows, setRows] = useState<Check[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const run = useCallback(async () => {
    setLoading(true);
    const { data, error: e } = await supabase.rpc('security_audit');
    if (e) setError(friendlyError(e, 'Could not run the security check. Make sure the latest database migration has been applied.'));
    else { setError(null); setRows((data ?? []) as Check[]); }
    setLoading(false);
  }, []);
  useEffect(() => { run(); }, [run]);
  const bad = rows.filter((r) => r.status === 'fail').length;
  const warn = rows.filter((r) => r.status === 'warn').length;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={run} className="px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-sm flex items-center gap-2"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />Run check again</button>
        {rows.length > 0 && <p className="text-sm text-slate-500">{bad === 0 && warn === 0 ? 'Everything looks secure.' : `${bad} problem(s), ${warn} warning(s).`}</p>}
      </div>
      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl px-5 py-4 text-sm">{error}</div>}
      <div className={`${box} divide-y divide-slate-50`}>
        {rows.map((r) => {
          const [color, Icon] = CHECK_STYLE[r.status];
          return (
            <div key={r.check_name} className="px-4 py-3 flex items-start gap-3 text-sm">
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${color}`} />
              <div><p className="font-medium">{r.check_name}</p><p className="text-slate-500 break-words">{r.detail}</p></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AuditLog() {
  const [tab, setTab] = useState<'activity' | 'errors' | 'security'>('activity');
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {([['activity', 'Activity log'], ['errors', 'Error log'], ['security', 'Security check']] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`px-3 py-2 rounded-lg text-sm font-semibold ${tab === id ? 'bg-teal-600 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>{label}</button>
        ))}
      </div>
      {tab === 'activity' ? <ActivityTab /> : tab === 'errors' ? <ErrorsTab /> : <SecurityTab />}
    </div>
  );
}
