import { useEffect, useRef } from 'react';

/**
 * Open windows of the EX AI page, newest last. The phone's Back button asks the page to close
 * the newest one before it leaves the page: the Android app calls `window.__exaiBack()`.
 */
const open: { close: () => void }[] = [];

export function backClose(): boolean {
  const top = open.at(-1);
  if (!top) return false;
  top.close();
  return true;
}

/** While `active`, the phone's Back button runs `close` instead of leaving the page. */
export function useBackClose(active: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!active) return;
    const entry = { close: () => latest.current() };
    open.push(entry);
    (window as { __exaiBack?: () => boolean }).__exaiBack = backClose;
    return () => { const at = open.indexOf(entry); if (at >= 0) open.splice(at, 1); };
  }, [active]);
}

export const backStackSize = () => open.length;
