/** Teachers, students and parents sign in with a phone number. Internally it is a private e-mail address. */
export const PHONE_DOMAIN = 'merawi-phone.example.com';

export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/\D/g, '');
  if (d.startsWith('251') && d.length === 12) return d;
  if (d.length === 10 && d.startsWith('0')) return `251${d.slice(1)}`;
  if (d.length === 9) return `251${d}`;
  if (d.length >= 8 && d.length <= 15) return d;
  return null;
}

/** "0911 23 45 67" -> 251911234567@…, "name@mail.com" stays as is. null when it is neither. */
export function loginEmail(input: string): string | null {
  const t = input.trim().toLowerCase();
  if (t.includes('@')) return t;
  const p = normalizePhone(t);
  return p ? `${p}@${PHONE_DOMAIN}` : null;
}

/** What to show for an account: its phone number, or its real e-mail. */
export function accountLabel(email: unknown, phone?: unknown): string {
  if (phone) return String(phone);
  const e = String(email ?? '');
  return e.endsWith(`@${PHONE_DOMAIN}`) ? `+${e.split('@')[0]}` : e;
}
