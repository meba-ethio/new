import { supabase } from './supabase';

export interface NewLogin {
  role: 'teacher' | 'student' | 'parent';
  full_name: string;
  phone: string;
  password: string;
  teacher_id?: string;
  student_id?: string;
  child_ids?: string[];
  relationship?: string;
}

async function call(body: Record<string, unknown>): Promise<void> {
  const { data, error } = await supabase.functions.invoke('admin-users', { body });
  if (error) {
    let msg = 'Could not reach the server. Make sure the admin-users function is deployed.';
    try { const j = await (error as unknown as { context: Response }).context.json(); if (j?.error) msg = String(j.error); } catch { /* keep default */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(String(data.error));
}

export const createLogin = (v: NewLogin) => call({ action: 'create', ...v });
export const setUserPassword = (userId: string, password: string) => call({ action: 'set_password', user_id: userId, password });

/** Easy to read out loud: no 0/O or 1/l/I. */
export function generatePassword(len = 8): string {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join('');
}
