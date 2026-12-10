export function Emblem({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M32 8 52 16v16c0 12-8.5 21-20 24C20.5 53 12 44 12 32V16z" fill="none" stroke="var(--info)" strokeWidth="3.5" />
      <circle cx="25" cy="29" r="4.5" fill="var(--info)" />
      <circle cx="39" cy="29" r="4.5" fill="var(--info)" />
      <path d="M26 41q6 4 12 0" stroke="var(--ok)" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}
