import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useBackClose } from '@/lib/back-stack';

/**
 * The white glass window every rich EX AI result opens in, over the conversation. The chat
 * stays mounted underneath, so closing it returns to the same place in the conversation.
 */
export function GlassOverlay({ label, closeLabel, onClose, tools, big, children }: { label: string; closeLabel: string; onClose: () => void; tools?: ReactNode; big?: boolean; children: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  // The newest close handler is kept aside: a new one on every render must not run the effect again,
  // or the focus would jump from the writing field to the Back button while the person types.
  const latest = useRef(onClose);
  latest.current = onClose;
  useBackClose(true, onClose);
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    close.current?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') latest.current(); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); before?.focus({ preventScroll: true }); };
  }, []);
  return <div className="exglass" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
    <div className="exglass-panel" data-big={big || undefined} onClick={(event) => event.stopPropagation()}>
      <header className="exglass-top">
        <button ref={close} type="button" className="exglass-btn" aria-label={closeLabel} onClick={onClose}><ChevronLeft /></button>
        <strong>{label}</strong>
        <div className="exglass-tools">{tools}</div>
      </header>
      {children}
    </div>
  </div>;
}
