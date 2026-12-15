import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { isRole, type Role } from './permissions';

export interface Profile {
  id: string;
  role: Role;
  teacherId: string | null;
  studentId: string | null;
  name: string;
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  // id of the signed-in user whose role has been looked up at least once.
  // Until then we show the spinner, never the "no access" screen.
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      // A token refresh or a tab refocus fires this again for the same user. Keep the old
      // object then, so the app does not reload the role and flash back to the start page.
      setSession((prev) => (prev && s && prev.user.id === s.user.id ? prev : s));
      setAuthReady(true);
      if (!s) { setProfile(null); setCheckedFor(null); setProfileError(null); }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  // Load the role, then re-check it every minute and whenever the tab regains focus, so an
  // administrator changing or deactivating an account takes effect without waiting for a sign-out.
  useEffect(() => {
    if (!userId) return;
    let off = false;
    setProfile(null);
    setProfileError(null);
    const ask = () => supabase.rpc('my_profile');
    const fetchProfile = async (first: boolean) => {
      let res = await ask();
      if (res.error && first) {
        // one quick retry: the very first call right after sign-in can fail on a slow network
        await new Promise((r) => setTimeout(r, 800));
        if (off) return;
        res = await ask();
      }
      if (off) return;
      if (res.error) {
        if (!first) return; // transient network problem: keep the current view
        setProfile(null);
        setProfileError(res.error.message);
      } else {
        setProfileError(null);
        const p = Array.isArray(res.data) ? res.data[0] : null;
        const next: Profile | null = p && isRole(p.role)
          ? { id: p.id, role: p.role, teacherId: p.teacher_id, studentId: p.student_id, name: p.full_name }
          : null;
        setProfile((prev) => (prev && next && prev.id === next.id && prev.role === next.role && prev.teacherId === next.teacherId && prev.studentId === next.studentId ? prev : next));
      }
      if (first) setCheckedFor(userId);
    };
    fetchProfile(true);
    const timer = setInterval(() => fetchProfile(false), 60_000);
    const onVisible = () => { if (document.visibilityState === 'visible') fetchProfile(false); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { off = true; clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [userId]);

  const loading = !authReady || (userId !== null && checkedFor !== userId);
  return { session, profile, loading, profileError };
}
