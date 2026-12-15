import { usePhotoUrl } from '@/lib/photos';
import type { Student } from '@/lib/types';

/** The student's photo, or their initials when there is none. */
export default function StudentAvatar({ student, className = 'w-9 h-9 text-xs' }: { student: Student; className?: string }) {
  const url = usePhotoUrl(student.photo_path);
  const base = `${className} rounded-full shrink-0`;
  if (url) return <img src={url} alt={student.full_name} className={`${base} object-cover`} />;
  return (
    <div className={`${base} bg-gradient-to-br from-teal-500 to-cyan-500 text-white flex items-center justify-center font-bold`}>
      {student.full_name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
    </div>
  );
}
