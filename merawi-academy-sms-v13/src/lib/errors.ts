import { supabase } from './supabase';

interface PgLike { code?: string; message?: string; details?: string; hint?: string; status?: number }

/** Turns Supabase/Postgres/network errors into a short message a school admin can act on. */
export function friendlyError(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const e = (err ?? {}) as PgLike;
  const msg = String(e.message ?? (typeof err === 'string' ? err : ''));
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'No connection to the server. Check your internet and try again.';
  if (/jwt expired|invalid jwt|not authenticated/i.test(msg) || e.status === 401) return 'Your session has expired. Please sign in again.';
  switch (e.code) {
    case '42501': return 'You do not have permission to do that.';
    case '23505': return 'This record already exists (a duplicate value was entered).';
    case '23503': return 'This record is linked to other data, so it cannot be changed or deleted. Remove the linked records first.';
    case '23502': return 'A required field is missing.';
    case '23514': return 'One of the values is not allowed. Please check the form.';
    case '22P02': case '22007': case '22003': return 'One of the values has an invalid format.';
    case 'PGRST116': return 'The record could not be found. It may have been deleted.';
    case '42P01': case 'PGRST205': return 'The database is missing a table. Ask the developer to apply the latest migration.';
    case '42883': case 'PGRST202': return 'The database is missing a function. Ask the developer to apply the latest migration.';
  }
  // messages we raise ourselves in SQL are already human-readable
  if (/^(Only an administrator|This submission|Submission not found|At least one active administrator|You cannot change your own|The selected (user|fee))/.test(msg)) return msg;
  if (msg && msg.length < 140 && !/relation|column|syntax|violates|policy|permission denied/i.test(msg)) return msg;
  return fallback;
}

const seen = new Set<string>();

/** Best-effort report of an unexpected error to the admin-visible error log. Never throws. */
export async function reportError(err: unknown, context?: string): Promise<void> {
  try {
    const e = err as Error & PgLike;
    const message = e?.message || String(err);
    const key = `${context}|${message}`;
    if (seen.has(key)) return;           // don't spam the same error
    seen.add(key);
    await supabase.rpc('log_client_error', {
      msg: message,
      stack_trace: e?.stack ?? (e?.code ? `code ${e.code}${e.details ? ': ' + e.details : ''}` : null),
      ctx: context ?? null,
      page: window.location.pathname,
    });
  } catch { /* logging must never break the app */ }
}

export async function logEvent(evt: 'LOGIN' | 'LOGOUT' | 'EXPORT' | 'PRINT', info?: string): Promise<void> {
  try { await supabase.rpc('log_event', { evt, info: info ?? null }); } catch { /* ignore */ }
}
