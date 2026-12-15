import { supabase } from './supabase';

/** The materials bucket is private: open a short-lived signed link instead of a public URL. */
export async function openMaterial(path: string): Promise<void> {
  const { data, error } = await supabase.storage.from('materials').createSignedUrl(path, 60);
  if (error || !data) throw error ?? new Error('Could not open file');
  window.open(data.signedUrl, '_blank', 'noopener');
}

/** Payment-proof files live in a private bucket under <auth uid>/…; open via a short-lived signed link. */
export async function openProof(path: string): Promise<void> {
  const { data, error } = await supabase.storage.from('payment-proofs').createSignedUrl(path, 60);
  if (error || !data) throw error ?? new Error('Could not open file');
  window.open(data.signedUrl, '_blank', 'noopener');
}

export async function uploadProof(file: File): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id;
  if (!uid) throw new Error('Not signed in');
  if (file.size > 5 * 1024 * 1024) throw new Error('File must be 5 MB or smaller');
  const ext = (file.name.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('payment-proofs').upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}
