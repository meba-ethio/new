import { useEffect, useMemo, useState } from 'react';
import type { Mark, Student } from '@/lib/types';
import { GRADES, TERMS, letterGrade, scoreColor } from '@/lib/constants';
import { upsertMark } from '@/lib/api';
import { useYear } from '@/lib/year';
import { ClipboardList, Save, Check } from 'lucide-react';

interface Props {
  students: Student[];
  marks: Mark[];
  onDataChanged: () => void;
  /** teachers: only these courses may be graded (the ones the administrator assigned to them) */
  allowedSubjects?: string[];
  /** teachers: the class's grade, so the picker starts on it */
  lockedGrade?: number;
}

export default function GradeEntry({ students, marks, onDataChanged, allowedSubjects, lockedGrade }: Props) {
  const { year, past, subjects: allSubjects } = useYear();
  const subjects = useMemo(
    () => (allowedSubjects ? allSubjects.filter((s) => allowedSubjects.some((a) => a.trim().toLowerCase() === s.trim().toLowerCase())) : allSubjects),
    [allSubjects, allowedSubjects]
  );
  const [grade, setGrade] = useState(lockedGrade ?? 1);
  const [picked, setSubject] = useState('');
  // fall back to the first course if nothing is picked or the picked one was removed
  const subject = subjects.includes(picked) ? picked : subjects[0] ?? '';
  const [term, setTerm] = useState(TERMS[0]);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const activeStudents = useMemo(
    () =>
      students
        .filter((s) => s.status === 'active' && s.grade === grade)
        .sort((a, b) => a.full_name.localeCompare(b.full_name)),
    [students, grade]
  );

  useEffect(() => {
    const map: Record<string, string> = {};
    for (const m of marks) {
      if (m.subject === subject && m.term === term) {
        map[m.student_id] = String(Number(m.score));
      }
    }
    setScores(map);
    setSavedIds(new Set());
  }, [grade, subject, term, marks]);

  async function saveAll() {
    setSaving(true);
    setError(null);
    try {
      const entries = Object.entries(scores).filter(([, v]) => v !== '');
      for (const [, value] of entries) {
        const score = Number(value);
        if (Number.isNaN(score) || score < 0 || score > 100) {
          throw new Error('Scores must be between 0 and 100.');
        }
      }
      for (const [studentId, value] of entries) {
        await upsertMark(studentId, subject, term, Number(value), year);
        setSavedIds((prev) => new Set(prev).add(studentId));
      }
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save scores. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  const filled = Object.values(scores).filter((v) => v !== '').length;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center">
            <ClipboardList className="w-5 h-5 text-teal-600" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Enter grades</h2>
            <p className="text-sm text-slate-500">Pick a class, subject and term, then type each score</p>
            {past && <p className="text-sm text-amber-700">{year} is a past year — view only.</p>}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">Grade</label>
            <select
              value={grade}
              onChange={(e) => setGrade(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition"
            >
              {GRADES.map((g) => (
                <option key={g} value={g}>Grade {g}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">Subject</label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition"
            >
              {subjects.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">Term</label>
            <select
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition"
            >
              {TERMS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {activeStudents.length === 0 ? (
          <p className="px-5 py-12 text-center text-slate-400">
            No active students in Grade {grade}. Add students first from the Students tab.
          </p>
        ) : (
          <>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left">
                  <th className="px-5 py-3 font-semibold text-slate-500">Student</th>
                  <th className="px-5 py-3 font-semibold text-slate-500 w-40">Score (0–100)</th>
                  <th className="px-5 py-3 font-semibold text-slate-500 w-24 text-right">Grade</th>
                </tr>
              </thead>
              <tbody>
                {activeStudents.map((s) => {
                  const value = scores[s.id] ?? '';
                  const num = Number(value);
                  return (
                    <tr key={s.id} className="border-b border-slate-100 last:border-0 hover:bg-teal-50/40 transition-colors">
                      <td className="px-5 py-2.5 font-medium text-slate-800">{s.full_name}</td>
                      <td className="px-5 py-2.5">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={value}
                            disabled={past}
                            onChange={(e) => {
                              const v = e.target.value;
                              setScores((prev) => ({ ...prev, [s.id]: v }));
                              setSavedIds((prev) => {
                                const next = new Set(prev);
                                next.delete(s.id);
                                return next;
                              });
                            }}
                            placeholder="—"
                            className="w-28 rounded-lg border border-slate-300 px-3 py-1.5 pr-9 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition"
                          />
                          {savedIds.has(s.id) && (
                            <Check className="w-4 h-4 text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2" />
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        {value !== '' && !Number.isNaN(num) && num >= 0 && num <= 100 ? (
                          <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${scoreColor(num)}`}>
                            {letterGrade(num)}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-100 bg-slate-50/50">
              <p className="text-xs text-slate-500">
                {filled} of {activeStudents.length} scores filled · {subject} · {term}
              </p>
              <button
                onClick={saveAll}
                disabled={past || saving || filled === 0}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 shadow-sm disabled:opacity-50 transition"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving…' : 'Save scores'}
              </button>
            </div>
          </>
        )}
      </div>

      {error && (
        <p className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-4 py-3">{error}</p>
      )}
    </div>
  );
}
