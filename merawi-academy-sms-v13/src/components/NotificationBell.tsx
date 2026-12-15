import { useCallback, useEffect, useRef, useState } from 'react';
import { ethDateTime } from '@/lib/ethDate';
import { Bell } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface Note { id: string; kind: string; title: string; body: string | null; read: boolean; created_at: string }

export default function NotificationBell() {
  const [items, setItems] = useState<Note[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('notifications').select('id,kind,title,body,read,created_at').order('created_at', { ascending: false }).limit(30);
    setItems((data ?? []) as Note[]);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    const ch = supabase.channel('notifications-live').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, load).subscribe();
    return () => { clearInterval(t); supabase.removeChannel(ch); };
  }, [load]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const unread = items.filter((n) => !n.read).length;

  async function markAll() {
    await supabase.from('notifications').update({ read: true }).eq('read', false);
    load();
  }
  async function markOne(n: Note) {
    if (n.read) return;
    await supabase.from('notifications').update({ read: true }).eq('id', n.id);
    load();
  }

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => { setOpen(!open); if (!open) load(); }} aria-label="Notifications" className="relative p-2.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800">
        <Bell className="w-4 h-4" />
        {unread > 0 && <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white border border-slate-200 rounded-2xl shadow-xl z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <p className="font-semibold text-sm">Notifications</p>
            {unread > 0 && <button onClick={markAll} className="text-xs font-semibold text-teal-700 hover:underline">Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.map((n) => (
              <button key={n.id} onClick={() => markOne(n)} className={`w-full text-left px-4 py-3 border-b border-slate-50 hover:bg-slate-50 ${n.read ? '' : 'bg-teal-50/50'}`}>
                <p className="text-sm font-medium text-slate-900 flex items-center gap-2">{!n.read && <span className="w-2 h-2 rounded-full bg-teal-600 shrink-0" />}{n.title}</p>
                {n.body && <p className="text-xs text-slate-600 mt-0.5">{n.body}</p>}
                <p className="text-[11px] text-slate-400 mt-1">{ethDateTime(n.created_at)}</p>
              </button>
            ))}
            {items.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-400">No notifications yet.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
