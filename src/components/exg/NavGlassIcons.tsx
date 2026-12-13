import { useId, type ReactNode } from 'react';

/** Static silver bevels match the supplied plane without animated filters. */
function GlassSymbol({ children, solid = false }: { children: ReactNode; solid?: boolean }) {
  const id = useId().replace(/:/g, '');
  return <svg viewBox="0 0 40 40" className="nav-glass-symbol" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-silver`} x1="0" y1="0" x2="0.7" y2="1">
        <stop offset="0" className="nav-silver-light" />
        <stop offset=".27" className="nav-silver-mid" />
        <stop offset=".46" className="nav-silver-light" />
        <stop offset=".68" className="nav-silver-edge" />
        <stop offset=".88" className="nav-silver-light" />
        <stop offset="1" className="nav-silver-mid" />
      </linearGradient>
    </defs>
    <g fill={solid ? `url(#${id}-silver)` : 'none'} stroke="var(--nav-glass-edge)" strokeWidth={solid ? 1 : 3.9} strokeLinecap="round" strokeLinejoin="round">{children}</g>
    <g fill={solid ? `url(#${id}-silver)` : 'none'} stroke={`url(#${id}-silver)`} strokeWidth={solid ? .3 : 2.5} strokeLinecap="round" strokeLinejoin="round">{children}</g>
  </svg>;
}

export function HomeGlassIcon() {
  return <GlassSymbol solid><path d="M5 10h13l-1.2 4H9.4l-1 4h7l-1 4h-7l-1 4h7.6l-1 4H1l5-20Zm15 0h5l2.2 6 4.5-6H37l-8 10 4 10h-5l-2.5-6.4-4.8 6.4h-5.2L24 19.6Z" /></GlassSymbol>;
}
export function TrophyGlassIcon() {
  return <GlassSymbol><path d="M12 7h16v10c0 6-3.6 9-8 9s-8-3-8-9V7ZM12 10H6v5c0 5 3 7 7 7m15-12h6v5c0 5-3 7-7 7M20 26v7m-6 1h12" /></GlassSymbol>;
}
export function ClansGlassIcon() {
  return <GlassSymbol><path d="m14 7-1-5 7 4 7-4-1 5H14ZM13 35v-3c0-5 3-8 7-8s7 3 7 8v3M4 33v-3c0-4 2-6 5-6m27 9v-3c0-4-2-6-5-6" /><circle cx="20" cy="16" r="5" /><circle cx="8" cy="17" r="3" /><circle cx="32" cy="17" r="3" /></GlassSymbol>;
}
export function ProfileGlassIcon() {
  return <GlassSymbol><circle cx="20" cy="20" r="16" /><path d="M15 30V12h13m-13 7h10" /></GlassSymbol>;
}