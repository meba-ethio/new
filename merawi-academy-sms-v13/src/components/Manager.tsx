import { friendlyError } from '@/lib/errors';
import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Row } from '@/lib/admin';

export interface Field {
  key: string;
  label: string;
  type?: 'text' | 'email' | 'number' | 'date' | 'select' | 'checkbox';
  /** table-only column computed from the row (not shown in the form) */
  computed?: (row: Record<string, unknown>) => string;
  options?: { value: string; label: string }[];
  required?: boolean;
  /** show this input only while the form values satisfy the condition (hidden values are saved as empty) */
  showIf?: (values: Record<string, string | boolean>) => boolean;
  /** disable this input for the given row (e.g. an admin's own role) */
  lockedWhen?: (row: Row | null) => boolean;
  hint?: string;
}

interface Props {
  title: string;
  rows: Row[];
  fields: Field[];
  display: (row: Row, key: string) => string;
  onSave: (values: Row, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  /** return false to hide the delete button for a row */
  canDelete?: (row: Row) => boolean;
}

const input = 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500';

export default function Manager({ title, rows, fields, display, onSave, onDelete, canDelete }: Props) {
  const [editing, setEditing] = useState<Row | null>(null);
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const formFields = fields.filter((f) => !f.computed);

  function openForm(row: Row | null) {
    const v: Record<string, string | boolean> = {};
    formFields.forEach((f) => {
      const cur = row?.[f.key];
      v[f.key] = f.type === 'checkbox' ? (row ? Boolean(cur) : true) : cur == null ? (f.type === 'select' ? '' : '') : String(cur);
    });
    setValues(v);
    setEditing(row);
    setError(null);
    setOpen(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const out: Row = {};
    formFields.forEach((f) => {
      const v = values[f.key];
      if (f.showIf && !f.showIf(values)) { out[f.key] = null; return; }
      out[f.key] = f.type === 'checkbox' ? Boolean(v) : v === '' ? null : f.type === 'number' ? Number(v) : (v as string);
    });
    try {
      await onSave(out, editing?.id);
      setOpen(false);
    } catch (err) {
      setError(friendlyError(err, 'Could not save. Please try again.'));
    }
  }

  async function remove(row: Row) {
    if (!row.id || !window.confirm('Delete this record? This cannot be undone.')) return;
    try {
      await onDelete(row.id);
    } catch (err) {
      window.alert(friendlyError(err, 'Could not delete this record.'));
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
      <div className="flex items-center justify-between p-4 border-b border-slate-100">
        <h2 className="font-semibold text-slate-900">{title} <span className="text-slate-400 font-normal">({rows.length})</span></h2>
        <button onClick={() => openForm(null)} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-teal-600 text-white text-sm font-semibold hover:bg-teal-500">
          <Plus className="w-4 h-4" /> Add
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-100">
              {fields.map((f) => <th key={f.key} className="px-4 py-3 font-medium">{f.label}</th>)}
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={fields.length + 1} className="px-4 py-10 text-center text-slate-400">Nothing here yet.</td></tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50">
                {fields.map((f) => <td key={f.key} className="px-4 py-3 text-slate-700">{f.computed ? f.computed(r) : display(r, f.key)}</td>)}
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button onClick={() => openForm(r)} aria-label="Edit" className="p-2 text-slate-500 hover:text-teal-700"><Pencil className="w-4 h-4" /></button>
                  {(!canDelete || canDelete(r)) && <button onClick={() => remove(r)} aria-label="Delete" className="p-2 text-slate-500 hover:text-rose-600"><Trash2 className="w-4 h-4" /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form onSubmit={submit} className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">{editing ? 'Edit' : 'Add'} {title.replace(/s$/, '')}</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close"><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            {formFields.filter((f) => !f.showIf || f.showIf(values)).map((f) => (
              <label key={f.key} className="block text-sm font-medium text-slate-700">
                {f.type === 'checkbox' ? (
                  <span className="flex items-center gap-2">
                    <input type="checkbox" disabled={f.lockedWhen?.(editing)} checked={Boolean(values[f.key])} onChange={(e) => setValues({ ...values, [f.key]: e.target.checked })} /> {f.label}
                  </span>
                ) : (
                  <>
                    <span className="block mb-1">{f.label}</span>
                    {f.type === 'select' ? (
                      <select className={input} disabled={f.lockedWhen?.(editing)} required={f.required} value={String(values[f.key])} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                        <option value="">{f.required ? 'Select…' : '— None —'}</option>
                        {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : (
                      <input className={input} disabled={f.lockedWhen?.(editing)} type={f.type ?? 'text'} step={f.type === 'number' ? 'any' : undefined} required={f.required} value={String(values[f.key])} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
                    )}
                  </>
                )}
                {f.hint && <span className="block mt-1 text-xs font-normal text-slate-400">{f.lockedWhen?.(editing) ? 'You cannot change this on your own account.' : f.hint}</span>}
              </label>
            ))}
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-teal-600 hover:bg-teal-500">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
