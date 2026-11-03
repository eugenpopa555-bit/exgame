type P = { className?: string };

/** Original dragon mark inside a house (used instead of third-party logos). */
export function HomeDragonIcon({ className }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none">
      <path d="M4 15 16 4l12 11" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 13v14h18V13" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path
        d="M11 21c1.5-4 6-5.5 9-3.5-2-.2-3.4.6-4 1.8 2.2-.6 4 .3 4.6 2-1.4-.8-3-.7-4.2.2-1 .8-2.6.8-3.6.2l2-1.2c-1.6.2-2.9.4-3.8.5Z"
        fill="var(--brand-red)"
      />
    </svg>
  );
}

export function TrophyGemIcon({ className }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none">
      <path d="M16 3 26 7v8c0 6-4.5 10.5-10 13C10.5 25.5 6 21 6 15V7l10-4Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="m11 13 2.5-3h5L21 13l-5 6-5-6Z" fill="currentColor" opacity=".85" />
      <path d="M11 13h10" stroke="var(--background)" strokeWidth="1" />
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
