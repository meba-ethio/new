import { supabase } from './supabase';

export type Row = Record<string, string | number | boolean | null> & { id?: string };

export const TABLES = ['departments', 'teachers', 'classes', 'courses', 'class_assignments', 'app_users',
  'students', 'fees', 'payments', 'transport_routes', 'student_transport', 'staff_members', 'payroll', 'class_schedule', 'parent_students'] as const;
export type TableName = (typeof TABLES)[number];

export async function listRows(table: string): Promise<Row[]> {
  const { data, error } = await supabase.from(table).select('*').order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Row[];
}

export async function saveRow(table: string, values: Row, id?: string): Promise<void> {
  const q = id ? supabase.from(table).update(values).eq('id', id) : supabase.from(table).insert(values);
  const { error } = await q;
  if (error) throw error;
}

export async function removeRow(table: string, id: string): Promise<void> {
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw error;
}

export async function getSettings(): Promise<Row> {
  const { data, error } = await supabase.from('school_settings').select('*').eq('id', 1).single();
  if (error) throw error;
  return data as Row;
}

export async function saveSettings(values: Row): Promise<void> {
  const { error } = await supabase.from('school_settings').upsert({ ...values, id: 1 });
  if (error) throw error;
}
