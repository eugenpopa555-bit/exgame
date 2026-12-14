import type { ReactNode } from 'react';

/** Plain black symbols on the glass bar; the active tab is shown by the pill behind, not by colour. */
function NavSymbol({ children, solid = false }: { children: ReactNode; solid?: boolean }) {
  return <svg viewBox="0 0 24 24" className="nav-symbol" aria-hidden="true" fill={solid ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={solid ? 1.6 : 2.1} strokeLinecap="round" strokeLinejoin="round">{children}</svg>;
}

export function HomeGlassIcon() {
  return <NavSymbol solid><path d="M4 10.7 12 4l8 6.7v7.8a1.5 1.5 0 0 1-1.5 1.5h-3.7v-4.6a1.4 1.4 0 0 0-1.4-1.4h-2.8a1.4 1.4 0 0 0-1.4 1.4V20H5.5A1.5 1.5 0 0 1 4 18.5Z" /></NavSymbol>;
}
export function TrophyGlassIcon() {
  return <NavSymbol><path d="M7.5 4h9v6a4.5 4.5 0 0 1-9 0V4ZM7.5 6H4v1.8c0 2.3 1.6 3.7 3.8 3.7M16.5 6H20v1.8c0 2.3-1.6 3.7-3.8 3.7M12 14.5V19m-3.5 1h7" /></NavSymbol>;
}
export function MessagesGlassIcon() {
  return <NavSymbol><path d="M20.5 4 3.5 4.6l5.2 5.2 2 9.2L20.5 4Zm-11.8 5.8L20.5 4" /></NavSymbol>;
}
export function ClansGlassIcon() {
  return <NavSymbol><path d="m9 6.2-.6-3 3.6 2.2 3.6-2.2-.6 3H9ZM7.5 20.5v-1.6c0-2.8 1.9-4.6 4.5-4.6s4.5 1.8 4.5 4.6v1.6M2.5 19.5v-1.2c0-2.1 1.2-3.4 3-3.4m16 4.6v-1.2c0-2.1-1.2-3.4-3-3.4" /><circle cx="12" cy="10.3" r="2.7" /><circle cx="5.3" cy="11.3" r="1.8" /><circle cx="18.7" cy="11.3" r="1.8" /></NavSymbol>;
}
