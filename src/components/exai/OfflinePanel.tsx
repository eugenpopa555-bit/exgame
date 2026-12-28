import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useBackClose } from '@/lib/back-stack';
import type { Words } from './GuestAi';
/** Self-contained, account-local reader: its page has no network permission or AI calls. */
export function OfflinePanel({ T, onClose }: { T: Words; onClose?: () => void }) {
  useBackClose(!!onClose, () => onClose?.());
  useEffect(() => {
    const close = (event: MessageEvent) => { if (event.origin === location.origin && event.data === 'exai-offline-close') onClose?.(); };
    window.addEventListener('message', close); return () => window.removeEventListener('message', close);
  }, [onClose]);
  return <section className="exai-local-panel" role="dialog" aria-modal="true" aria-label={T('Salvate offline', 'Сохранено офлайн', 'Saved offline')}>
    {onClose && <button type="button" className="exai-round exai-local-close" aria-label={T('Înapoi la chat', 'Назад в чат', 'Back to the chat')} onClick={onClose}><X /></button>}
    <iframe title={T('Salvate offline', 'Сохранено офлайн', 'Saved offline')} src="/exai-offline/index.html" />
  </section>;
}
