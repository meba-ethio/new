/** The school emblem (public/logo-mark.svg). The name is written as text next to it so it follows light/dark theme. */
export default function Logo({ className = 'w-9 h-9' }: { className?: string }) {
  return <img src="/logo-mark.svg" alt="MER'AWI ACADEMY logo" className={`${className} object-contain`} />;
}
