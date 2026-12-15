import { useEffect, useState } from 'react';
import { supabase } from './supabase';

const BUCKET = 'student-photos';
const MAX_SIDE = 400;

/** Shrinks a picked image to a small JPEG, so phone photos upload quickly. */
export async function shrinkImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This file is not an image the browser can read. Use a JPG or PNG photo.');
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // transparent PNGs would otherwise turn black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process the photo.'))), 'image/jpeg', 0.85)
  );
}

export async function uploadPhoto(photo: Blob): Promise<string> {
  const path = `${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, photo, { contentType: 'image/jpeg' });
  if (error) throw new Error(`Could not upload the photo: ${error.message}`);
  return path;
}

/** Best effort: a leftover file is harmless, so failures are not shown to the user. */
export async function removePhoto(path: string | null | undefined): Promise<void> {
  if (path) await supabase.storage.from(BUCKET).remove([path]);
}

/** Temporary link to a private photo (null while loading or if there is none). */
export function usePhotoUrl(path: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    setUrl(null);
    if (path) {
      supabase.storage.from(BUCKET).createSignedUrl(path, 3600).then(({ data }) => {
        if (!off) setUrl(data?.signedUrl ?? null);
      });
    }
    return () => { off = true; };
  }, [path]);
  return url;
}
