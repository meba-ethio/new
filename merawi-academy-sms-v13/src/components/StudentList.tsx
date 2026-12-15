import StudentAvatar from '@/components/StudentAvatar';
import { useMemo, useState } from 'react';
import type { Mark, Student } from '@/lib/types';
import { STATUS_LABELS, letterGrade, scoreColor } from '@/lib/constants';
import { Pencil, Trash2, Search, UserPlus, ChevronDown, ChevronUp, FileText } from 'lucide-react';

interface Props {
  students: Student[];
  marks: Mark[];
  onAdd: () => void;
  onEdit: (s: Student) => void;
  onDelete: (s: Student) => void;
  onReport: (s: Student) => void;
  readOnly?: boolean;
}

type SortKey = 'name' | 'grade' | 'average';

const statusStyles: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  transferred: 'bg-amber-50 text-amber-700 border-amber-200',
  graduated: 'bg-sky-50 text-sky-700 border-sky-200',
};

export default function StudentList({ students, marks, onAdd, onEdit, onDelete, onReport, readOnly = false }: Props) {
  const [query, setQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('grade');
  const [sortAsc, setSortAsc] = useState(true);

  const avgByStudent = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const m of marks) {
      const cur = map.get(m.student_id) ?? { total: 0, count: 0 };
      cur.total += Number(m.score);
      cur.count += 1;
      map.set(m.student_id, cur);
    }
    const result = new Map<string, { avg: number; count: number }>();
    map.forEach((v, k) => result.set(k, { avg: v.total / v.count, count: v.count }));
    return result;
  }, [marks]);

  const filtered = useMemo(() => {
    let list = students.filter((s) => {
      if (gradeFilter !== 'all' && s.grade !== gradeFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (query && !s.full_name.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
    const dir = sortAsc ? 1 : -1;
    list = [...list].sort((a, b) => {
      if (sortKey === 'name') return a.full_name.localeCompare(b.full_name) * dir;
      if (sortKey === 'grade') return (a.grade - b.grade || a.full_name.localeCompare(b.full_name)) * dir;
      const av = avgByStudent.get(a.id)?.avg ?? -1;
      const bv = avgByStudent.get(b.id)?.avg ?? -1;
      return (av - bv) * dir;
    });
    return list;
  }, [students, query, gradeFilter, statusFilter, sortKey, sortAsc, avgByStudent]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  }

  const SortHeader = ({ label, k }: { label: string; k: SortKey }) => (
    <button
      onClick={() => toggleSort(k)}
      className="flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-800 transition"
    >
      {label}
      {sortKey === k &&
        (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name…"
            className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition"
          />
        </div>
        <select
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500 transition"
        >
          <option value="all">All grades</option>
          {Array.from({ length: 8 }, (_, i) => (
            <option key={i} value={i + 1}>
              Grade {i + 1}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500 transition"
        >
          <option value="all">All statuses</option>
          {Object.entries(STATUS_LABELS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        {!readOnly && <button
          onClick={onAdd}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 shadow-sm transition"
        >
          <UserPlus className="w-4 h-4" />
          Add student
        </button>}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left">
                <th className="px-4 py-3"><SortHeader label="Name" k="name" /></th>
                <th className="px-4 py-3"><SortHeader label="Grade" k="grade" /></th>
                <th className="px-4 py-3 hidden md:table-cell">Guardian</th>
                <th className="px-4 py-3 hidden sm:table-cell">Status</th>
                <th className="px-4 py-3"><SortHeader label="Average" k="average" /></th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                    No students found. Try a different search or add a new student.
                  </td>
                </tr>
              )}
              {filtered.map((s) => {
                const rec = avgByStudent.get(s.id);
                return (
                  <tr key={s.id} className="border-b border-slate-100 last:border-0 hover:bg-teal-50/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <StudentAvatar student={s} />
                        <div>
                          <p className="font-semibold text-slate-900">{s.full_name}</p>
                          <p className="text-xs text-slate-400 sm:hidden">
                            Grade {s.grade}{s.section} · {STATUS_LABELS[s.status]}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 font-medium">
                      Grade {s.grade}
                      <span className="text-slate-400">{s.section}</span>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-slate-600">
                      {s.guardian_name || '—'}
                      {s.guardian_phone && (
                        <span className="block text-xs text-slate-400">{s.guardian_phone}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusStyles[s.status]}`}>
                        {STATUS_LABELS[s.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {rec ? (
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${scoreColor(rec.avg)}`}>
                          {rec.avg.toFixed(1)}% · {letterGrade(rec.avg)}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">No marks yet</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => onReport(s)}
                          className="p-2 rounded-lg text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 transition"
                          aria-label={`Report card for ${s.full_name}`}
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        {!readOnly && <button
                          onClick={() => onEdit(s)}
                          className="p-2 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 transition"
                          aria-label={`Edit ${s.full_name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>}
                        {!readOnly && <button
                          onClick={() => onDelete(s)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                          aria-label={`Delete ${s.full_name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-500">
          Showing {filtered.length} of {students.length} students
        </div>
      </div>
    </div>
  );
}
