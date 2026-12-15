import { createClient } from '@supabase/supabase-js';
import { finishRecovery, startRecovery } from './recovery';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Subscribe as soon as the client exists, so the event from an email link is not missed.
supabase.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') startRecovery();
  if (event === 'SIGNED_OUT') finishRecovery();
});
