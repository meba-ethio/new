import StudentAvatar from '@/components/StudentAvatar';
import { useMemo, useState } from 'react';
import type { Attendance, Mark, ReportRemark, Student } from '@/lib/types';
import { SCHOOL_NAME } from '@/lib/brand';
import { TERMS, STATUS_LABELS, letterGrade, scoreColor } from '@/lib/constants';
import { upsertReportRemark } from '@/lib/api';
import { useYear } from '@/lib/year';
import { FileText, Printer, ArrowLeft, MessageSquareText, Check, Loader2 } from 'lucide-react';

interface Props {
  students: Student[];
  marks: Mark[];
  attendance: Attendance[];
  remarks: ReportRemark[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onRemarksChanged: () => void;
  readOnly?: boolean;
}

function average(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export default function ReportCard({
  students,
  marks,
  attendance,
  remarks,
  selectedId,
  onSelect,
  onRemarksChanged,
  readOnly = false,
}: Props) {
  const { year, past, subjects } = useYear();
  const student = students.find((s) => s.id === selectedId) ?? null;
  const [drafts, setDrafts] = useState<Record<string, { remark: string; conduct: string }>>({});
  const [savingTerm, setSavingTerm] = useState<string | null>(null);
  const [savedTerm, setSavedTerm] = useState<string | null>(null);
  const [remarkError, setRemarkError] = useState<string | null>(null);

  function draftFor(term: string) {
    const saved = remarks.find((r) => r.student_id === student?.id && r.term === term);
    return (
      drafts[`${student?.id ?? ''}:${term}`] ?? {
        remark: saved?.remark ?? '',
        conduct: saved?.conduct ?? '',
      }
    );
  }

  function setDraft(term: string, field: 'remark' | 'conduct', value: string) {
    if (!student) return;
    const key = `${student.id}:${term}`;
    setDrafts((d) => ({
      ...d,
      [key]: { ...draftFor(term), [field]: value } as { remark: string; conduct: string },
    }));
  }

  async function saveRemark(term: string) {
    if (!student) return;
    const draft = draftFor(term);
    setSavingTerm(term);
    setRemarkError(null);
    try {
      await upsertReportRemark(student.id, term, year, {
        remark: draft.remark.trim() || null,
        conduct: draft.conduct.trim() || null,
      });
      setSavedTerm(term);
      setDrafts((d) => {
        const next = { ...d };
        delete next[`${student.id}:${term}`];
        return next;
      });
      onRemarksChanged();
      setTimeout(() => setSavedTerm((t) => (t === term ? null : t)), 2500);
    } catch {
      setRemarkError(`Could not save the ${term} remarks. Please try again.`);
    } finally {
      setSavingTerm(null);
    }
  }

  const report = useMemo(() => {
    if (!student) return null;
    const studentMarks = marks.filter((m) => m.student_id === student.id);
    const studentRemarks = remarks.filter((r) => r.student_id === student.id);

    // current courses, plus any removed or renamed course the student still has marks in
    const rows = Array.from(new Set([...subjects, ...studentMarks.map((m) => m.subject)])).map((subject) => {
      const termScores = TERMS.map((term) => {
        const termMarks = studentMarks.filter((m) => m.subject === subject && m.term === term);
        return average(termMarks.map((m) => Number(m.score)));
      });
      const all = studentMarks.filter((m) => m.subject === subject).map((m) => Number(m.score));
      return { subject, termScores, overall: average(all) };
    });

    const overallAvg = average(studentMarks.map((m) => Number(m.score)));

    const records = attendance.filter((a) => a.student_id === student.id);
    const att = {
      present: records.filter((a) => a.status === 'present').length,
      late: records.filter((a) => a.status === 'late').length,
      absent: records.filter((a) => a.status === 'absent').length,
      total: records.length,
    };
    att.total = att.present + att.late + att.absent;
    const attRate = att.total > 0 ? ((att.present + att.late) / att.total) * 100 : null;

    return { rows, overallAvg, att, attRate, studentRemarks };
  }, [student, marks, attendance, remarks, subjects]);

  if (students.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm">
        <p className="px-5 py-12 text-center text-slate-400">
          No students yet. Add students first from the Students tab.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center print:hidden">
        <div className={`relative flex-1 ${readOnly ? 'hidden' : ''}`}>
          <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <select
            value={selectedId ?? ''}
            onChange={(e) => onSelect(e.target.value || null)}
            className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition"
          >
            <option value="">Choose a student…</option>
            {students
              .slice()
              .sort((a, b) => a.full_name.localeCompare(b.full_name))
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} — Grade {s.grade}{s.section}
                </option>
              ))}
          </select>
        </div>
        {student && (
          <button
            onClick={() => window.print()}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 shadow-sm transition"
          >
            <Printer className="w-4 h-4" />
            Print report card
          </button>
        )}
      </div>

      {!student ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm">
          <p className="px-5 py-12 text-center text-slate-400">
            Select a student above to view and print their report card.
          </p>
        </div>
      ) : (
        report && (
          <div className="print-area">
            {selectedId && !readOnly && (
              <button
                onClick={() => onSelect(null)}
                className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 mb-3 print:hidden transition"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to student list
              </button>
            )}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 sm:p-8 print:rounded-none print:border-0 print:shadow-none">
              <div className="text-center border-b border-slate-200 pb-5 mb-6">
                {student.photo_path && (
                  <div className="flex justify-center mb-3"><StudentAvatar student={student} className="w-24 h-24 text-2xl" /></div>
                )}
                <p className="text-sm font-bold tracking-wide text-teal-700">{SCHOOL_NAME}</p>
                <h2 className="text-xl font-bold text-slate-900">Student Report Card</h2>
                <p className="text-sm text-slate-500 mt-1">Academic Year {year}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm mb-6">
                <p><span className="text-slate-500">Student:</span> <span className="font-semibold text-slate-900">{student.full_name}</span></p>
                <p><span className="text-slate-500">Class:</span> <span className="font-semibold text-slate-900">Grade {student.grade}{student.section}</span></p>
                <p><span className="text-slate-500">Gender:</span> <span className="font-medium text-slate-900">{student.gender === 'M' ? 'Male' : 'Female'}</span></p>
                <p><span className="text-slate-500">Status:</span> <span className="font-medium text-slate-900">{STATUS_LABELS[student.status]}</span></p>
                {student.date_of_birth && (
                  <p><span className="text-slate-500">Date of birth:</span> <span className="font-medium text-slate-900">{student.date_of_birth}</span></p>
                )}
                {student.guardian_name && (
                  <p><span className="text-slate-500">Guardian:</span> <span className="font-medium text-slate-900">{student.guardian_name}{student.guardian_phone ? ` · ${student.guardian_phone}` : ''}</span></p>
                )}
              </div>

              <div className="overflow-x-auto mb-6">
                <table className="w-full text-sm border border-slate-200 rounded-lg overflow-hidden">
                  <thead>
                    <tr className="bg-slate-50 text-left">
                      <th className="px-4 py-2.5 font-semibold text-slate-600 border-b border-slate-200">Subject</th>
                      {TERMS.map((t) => (
                        <th key={t} className="px-4 py-2.5 font-semibold text-slate-600 border-b border-slate-200 text-center">{t}</th>
                      ))}
                      <th className="px-4 py-2.5 font-semibold text-slate-600 border-b border-slate-200 text-center">Average</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((r) => (
                      <tr key={r.subject} className="border-b border-slate-100 last:border-0">
                        <td className="px-4 py-2.5 font-medium text-slate-800">{r.subject}</td>
                        {r.termScores.map((score, i) => (
                          <td key={i} className="px-4 py-2.5 text-center text-slate-700">
                            {score !== null ? `${score.toFixed(1)} (${letterGrade(score)})` : '—'}
                          </td>
                        ))}
                        <td className="px-4 py-2.5 text-center">
                          {r.overall !== null ? (
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${scoreColor(r.overall)}`}>
                              {r.overall.toFixed(1)} · {letterGrade(r.overall)}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-4">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Overall academic average</p>
                  {report.overallAvg !== null ? (
                    <p className="text-2xl font-bold text-teal-700">
                      {report.overallAvg.toFixed(1)}%
                      <span className="text-base font-semibold text-slate-600 ml-2">({letterGrade(report.overallAvg)})</span>
                    </p>
                  ) : (
                    <p className="text-lg text-slate-400">No marks recorded yet</p>
                  )}
                </div>
                <div className="rounded-xl border border-sky-100 bg-sky-50/50 p-4">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Attendance</p>
                  {report.att.total > 0 ? (
                    <>
                      <p className="text-2xl font-bold text-sky-700">{report.attRate!.toFixed(1)}%</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {report.att.present} present · {report.att.late} late · {report.att.absent} absent of {report.att.total} days
                      </p>
                    </>
                  ) : (
                    <p className="text-lg text-slate-400">No attendance recorded yet</p>
                  )}
                </div>
              </div>

              {!readOnly && !past && (
              <div className="print:hidden bg-slate-50 rounded-xl border border-slate-200 p-4 sm:p-5 mb-6">
                <div className="flex items-center gap-2 mb-1">
                  <MessageSquareText className="w-4 h-4 text-teal-600" />
                  <h3 className="text-sm font-semibold text-slate-800">Teacher's remarks</h3>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  Write a remark and behavioral notes for each term. Saved remarks appear on the printed report card.
                </p>
                {remarkError && (
                  <p className="mb-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">{remarkError}</p>
                )}
                <div className="space-y-4">
                  {TERMS.map((term) => {
                    const saved = remarks.find((r) => r.student_id === student.id && r.term === term);
                    const draft = draftFor(term);
                    const dirty = draft.remark !== (saved?.remark ?? '') || draft.conduct !== (saved?.conduct ?? '');
                    return (
                      <div key={term} className="rounded-lg border border-slate-200 bg-white p-4">
                        <div className="flex items-center justify-between mb-3">
                          <p className="text-sm font-semibold text-slate-700">{term}</p>
                          {saved?.remark || saved?.conduct ? (
                            <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-medium">
                              <Check className="w-3.5 h-3.5" />
                              Saved
                            </span>
                          ) : null}
                        </div>
                        <label className="block text-xs font-medium text-slate-500 mb-1">Term remark</label>
                        <textarea
                          value={draft.remark}
                          onChange={(e) => setDraft(term, 'remark', e.target.value)}
                          rows={2}
                          placeholder={`e.g. Excellent progress in ${term.toLowerCase()}. Keep it up!`}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition resize-y"
                        />
                        <label className="block text-xs font-medium text-slate-500 mb-1 mt-3">Behavioral notes</label>
                        <textarea
                          value={draft.conduct}
                          onChange={(e) => setDraft(term, 'conduct', e.target.value)}
                          rows={2}
                          placeholder="e.g. Polite and helpful in class; needs to participate more in group work."
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition resize-y"
                        />
                        <div className="flex justify-end mt-3">
                          <button
                            onClick={() => saveRemark(term)}
                            disabled={savingTerm === term || (!dirty && !(saved?.remark || saved?.conduct))}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 disabled:opacity-50 disabled:cursor-not-allowed transition"
                          >
                            {savingTerm === term ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                Saving…
                              </>
                            ) : savedTerm === term ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Saved
                              </>
                            ) : (
                              'Save remarks'
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              )}

              <div className="border-t border-slate-200 pt-5 mb-6">
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Teacher's remarks</h3>
                <div className="space-y-3">
                  {TERMS.map((term) => {
                    const saved = report.studentRemarks.find((r) => r.term === term);
                    return (
                      <div key={term}>
                        <p className="text-xs font-semibold text-slate-600">{term}</p>
                        {saved?.remark || saved?.conduct ? (
                          <div className="text-sm text-slate-800 mt-0.5">
                            {saved?.remark && <p className="whitespace-pre-line">{saved.remark}</p>}
                            {saved?.conduct && (
                              <p className="whitespace-pre-line text-slate-600 mt-1">
                                <span className="font-medium text-slate-700">Conduct: </span>
                                {saved.conduct}
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-sm text-slate-400 mt-0.5">—</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-5 flex flex-col sm:flex-row justify-between gap-8 text-xs text-slate-500">
                <div className="flex-1">
                  <div className="border-t border-slate-300 w-48 mb-1" />
                  Homeroom teacher
                </div>
                <div className="flex-1 sm:text-right">
                  <div className="border-t border-slate-300 w-48 mb-1 sm:ml-auto" />
                  School director
                </div>
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}
