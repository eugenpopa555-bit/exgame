/** Gold Free Fire Prime crest with the level number; render only when the game reports a real Prime level. */
export function PrimeBadge({ level, size = 26, className = "" }: { level: number | null | undefined; size?: number; className?: string }) {
  if (!level || level < 1 || level > 8) return null;
  return (
    <span className={`pointer-events-none inline-block ${className}`} style={{ width: size, height: size }} aria-label={`Prime ${level}`} title={`Prime ${level}`}>
      <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
        <defs>
          <linearGradient id="prime-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="oklch(0.95 0.12 95)" />
            <stop offset="0.55" stopColor="oklch(0.8 0.16 75)" />
            <stop offset="1" stopColor="oklch(0.55 0.13 55)" />
          </linearGradient>
        </defs>
        <path d="M6 9 L12 15 L20 4 L28 15 L34 9 L32 22 L8 22 Z" fill="url(#prime-gold)" stroke="oklch(0.35 0.08 50)" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M9 20 H31 L29 33 L20 38 L11 33 Z" fill="oklch(0.28 0.07 280)" stroke="url(#prime-gold)" strokeWidth="2.4" strokeLinejoin="round" />
        <text x="20" y="32.5" textAnchor="middle" fontFamily="Russo One, sans-serif" fontSize="13" fill="oklch(0.97 0.08 95)" stroke="oklch(0.3 0.08 50)" strokeWidth="0.6">{level}</text>
      </svg>
    </span>
  );
}
