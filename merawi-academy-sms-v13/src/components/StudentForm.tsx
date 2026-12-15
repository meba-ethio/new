import { useEffect, useState } from 'react';
import { shrinkImage, usePhotoUrl } from '@/lib/photos';
import type { Student, StudentInput } from '@/lib/types';
import { GRADES, SECTIONS, STATUS_LABELS } from '@/lib/constants';
import { X } from 'lucide-react';

interface Props {
  initial?: Student | null;
  onClose: () => void;
  onSubmit: (input: StudentInput, newPhoto: Blob | null) => Promise<void>;
}

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition';

const labelCls = 'block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide';

export default function StudentForm({ initial, onClose, onSubmit }: Props) {
  const [form, setForm] = useState<StudentInput>({
    full_name: initial?.full_name ?? '',
    gender: initial?.gender ?? 'M',
    grade: initial?.grade ?? 1,
    section: initial?.section ?? 'A',
    date_of_birth: initial?.date_of_birth ?? '',
    guardian_name: initial?.guardian_name ?? '',
    guardian_phone: initial?.guardian_phone ?? '',
    address: initial?.address ?? '',
    status: initial?.status ?? 'active',
    photo_path: initial?.photo_path ?? null,
  });
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const savedUrl = usePhotoUrl(form.photo_path);

  useEffect(() => {
    if (!photo) { setPreview(null); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow picking the same file again
    if (!file) return;
    try {
      setPhoto(await shrinkImage(file));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof StudentInput>(key: K, value: StudentInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.full_name.trim()) {
      setError('Please enter the student\u2019s full name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        ...form,
        full_name: form.full_name.trim(),
        date_of_birth: form.date_of_birth || null,
        guardian_name: form.guardian_name || null,
        guardian_phone: form.guardian_phone || null,
        address: form.address || null,
      }, photo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-100 px-6 py-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            {initial ? 'Edit student' : 'Add new student'}
          </h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 flex items-center gap-4">
              {preview ?? savedUrl ? (
                <img src={preview ?? savedUrl!} alt="Student photo" className="w-20 h-20 rounded-full object-cover border border-slate-200" />
              ) : (
                <div className="w-20 h-20 rounded-full border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">No photo</div>
              )}
              <div className="flex flex-col items-start gap-2">
                <label className="cursor-pointer px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-teal-500">
                  Choose photo
                  <input type="file" accept="image/*" className="sr-only" onChange={pickPhoto} />
                </label>
                {(photo || form.photo_path) && (
                  <button type="button" className="text-sm text-rose-600" onClick={() => { setPhoto(null); set('photo_path', null); }}>Remove photo</button>
                )}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Full name *</label>
              <input
                className={inputCls}
                value={form.full_name}
                onChange={(e) => set('full_name', e.target.value)}
                placeholder="e.g. Abebe Kebede"
              />
            </div>
            <div>
              <label className={labelCls}>Gender</label>
              <select
                className={inputCls}
                value={form.gender}
                onChange={(e) => set('gender', e.target.value as 'M' | 'F')}
              >
                <option value="M">Male</option>
                <option value="F">Female</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Date of birth</label>
              <input
                type="date"
                className={inputCls}
                value={form.date_of_birth ?? ''}
                onChange={(e) => set('date_of_birth', e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Grade (1–8)</label>
              <select
                className={inputCls}
                value={form.grade}
                onChange={(e) => set('grade', Number(e.target.value))}
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    Grade {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Section</label>
              <select
                className={inputCls}
                value={form.section}
                onChange={(e) => set('section', e.target.value)}
              >
                {SECTIONS.map((s) => (
                  <option key={s} value={s}>
                    Section {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Guardian name</label>
              <input
                className={inputCls}
                value={form.guardian_name ?? ''}
                onChange={(e) => set('guardian_name', e.target.value)}
                placeholder="Parent or guardian"
              />
            </div>
            <div>
              <label className={labelCls}>Guardian phone</label>
              <input
                className={inputCls}
                value={form.guardian_phone ?? ''}
                onChange={(e) => set('guardian_phone', e.target.value)}
                placeholder="+251 ..."
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Address</label>
              <input
                className={inputCls}
                value={form.address ?? ''}
                onChange={(e) => set('address', e.target.value)}
                placeholder="City, sub-city, kebele"
              />
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select
                className={inputCls}
                value={form.status}
                onChange={(e) => set('status', e.target.value as StudentInput['status'])}
              >
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <p className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex gap-3 justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 shadow-sm disabled:opacity-60 transition"
            >
              {saving ? 'Saving…' : initial ? 'Save changes' : 'Add student'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
