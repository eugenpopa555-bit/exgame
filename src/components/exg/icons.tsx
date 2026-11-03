type P = { className?: string };

/** Original EX GAMING dragon mark (no third-party logos, no house frame). */
export function HomeDragonIcon({ className }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none">
      <path d="M5 21c2.5-8 10-12.5 18-9.5-3.4-.3-6 1-7 3.2 3.8-1 7.2.5 8.4 3.6-2.5-1.4-5.4-1.3-7.5.3-1.8 1.4-4.6 1.4-6.4.3l3.5-2.1c-2.8.4-5.2.8-9 4.2Z" fill="var(--brand-red)" />
      <path d="M21 9.5 26 6l-1.6 5.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="20" cy="15" r="1.1" fill="currentColor" />
    </svg>
  );
}

/** White paper plane on a blue round badge. */
export function PlaneBadgeIcon({ className }: P) {
  return (
    <span className={`tg-badge grid place-items-center rounded-full ${className ?? ""}`}>
      <svg viewBox="0 0 24 24" className="h-[58%] w-[58%] -translate-x-[1px]" fill="none">
        <path d="M21.5 3.5 2.8 10.8c-.9.4-.9 1.6 0 1.9l4.6 1.5 1.8 5.6c.2.7 1.1.9 1.6.4l2.6-2.5 4.7 3.5c.6.4 1.4.1 1.6-.6L22.9 5c.2-1-.6-1.8-1.4-1.5Z" fill="var(--primary-foreground)" />
        <path d="m7.4 14.2 10.8-7.6-8.3 9.2-.7 3.6" stroke="var(--tg-blue-deep)" strokeWidth="1.1" strokeLinejoin="round" opacity=".55" />
      </svg>
    </span>
  );
}

export function TrophyGemIcon({ className }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none">
      <path d="M9 5h14v6a7 7 0 0 1-14 0V5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M9 7H5.5v2.5A4.5 4.5 0 0 0 10 14M23 7h3.5v2.5A4.5 4.5 0 0 1 22 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M16 18v4M11 27h10M12.5 27l1-5h5l1 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChatPlaneIcon({ className }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none">
      <path d="M16 4C9 4 4 8.8 4 14.6c0 3 1.4 5.7 3.7 7.6L6.5 28l5.6-3c1.2.4 2.5.6 3.9.6 7 0 12-4.8 12-11S23 4 16 4Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="m10 15 11-4.5-2.5 10-3.2-2.6L13.5 20l.3-3.8L19 12" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export function CrownGroupIcon({ className }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none">
      <path d="m10 9-1-5 4 3 3-4 3 4 4-3-1 5H10Z" fill="var(--gold)" />
      <circle cx="16" cy="15" r="3.5" stroke="currentColor" strokeWidth="2" />
      <circle cx="7.5" cy="17" r="2.6" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="24.5" cy="17" r="2.6" stroke="currentColor" strokeWidth="1.8" />
      <path d="M9 28c0-4 3-7 7-7s7 3 7 7M2.5 27c0-3 2-5 5-5M29.5 27c0-3-2-5-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function GearIcon({ className }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </svg>
  );
}

/** Podium trophy with "FF" (or a custom label, e.g. a place number) engraved; color comes from `tone`. */
export function FfCup({ tone, label = "FF", className }: { tone: string; label?: string; className?: string }) {
  const id = "cup" + tone.replace(/[^a-z]/g, "");
  return (
    <svg viewBox="0 0 64 72" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`color-mix(in oklab, ${tone} 60%, white)`} />
          <stop offset=".55" stopColor={tone} />
          <stop offset="1" stopColor={`color-mix(in oklab, ${tone} 55%, black)`} />
        </linearGradient>
      </defs>
      <path d="M16 12H8v6a10 10 0 0 0 11 10M48 12h8v6a10 10 0 0 1-11 10" fill="none" stroke={`url(#${id})`} strokeWidth="4" strokeLinecap="round" />
      <path d="M15 6h34v16c0 10-7.6 18-17 18S15 32 15 22V6Z" fill={`url(#${id})`} />
      <path d="M28 40h8v10h-8z" fill={`url(#${id})`} />
      <path d="M20 54h24l3 10H17l3-10Z" fill={`url(#${id})`} />
      <text x="32" y="29" textAnchor="middle" fontFamily="'Russo One', sans-serif" fontSize={label.length > 1 ? 14 : 18} fontStyle="italic" fill="var(--background)" opacity=".85">{label}</text>
    </svg>
  );
}
