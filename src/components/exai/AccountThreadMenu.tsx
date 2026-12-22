import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import * as Dialog from '@radix-ui/react-dialog';
import { Archive, ArchiveRestore, Pencil, Pin, PinOff, Trash2, X } from 'lucide-react';
import { exaiChat, exaiDeleteChat, exaiUpdateChat } from '@/lib/exai-account.functions';
import type { AccountChat } from '@/lib/exai-account';
import type { Words } from './GuestAi';

type Props = { chat: AccountChat | null; T: Words; locale: string; onClose: () => void; onOpen: (id: string) => void; onChanged: () => void; onDeleted: (id: string) => void };

/** Preview and actions for one saved conversation of an EX AI account: pin, rename, archive, delete. */
export function AccountThreadMenu({ chat, T, locale, onClose, onOpen, onChanged, onDeleted }: Props) {
  const read = useServerFn(exaiChat), update = useServerFn(exaiUpdateChat), remove = useServerFn(exaiDeleteChat);
  const [mode, setMode] = useState<'actions' | 'rename' | 'delete'>('actions');
  const [title, setTitle] = useState(chat?.title ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const preview = useQuery({
    queryKey: ['exai-chat-preview', chat?.id], enabled: !!chat, staleTime: 30_000,
    queryFn: async () => { const reply = await read({ data: { id: chat!.id } }); return 'error' in reply ? [] : reply.lines.filter((line) => line.text).slice(-4); },
  });
  if (!chat) return null;
  const run = async (work: () => Promise<{ ok: boolean }>, after: () => void, problem: string) => {
    setBusy(true); setError('');
    try { const reply = await work(); if (!reply.ok) throw new Error('failed'); onChanged(); after(); onClose(); }
    catch { setError(problem); }
    finally { setBusy(false); }
  };
  const change = (patch: { pinned?: boolean; archived?: boolean; title?: string }) => run(() => update({ data: { id: chat.id, ...patch } }), () => undefined, T('Nu s-a putut salva. Încearcă din nou.', 'Не удалось сохранить. Попробуй ещё раз.', 'That could not be saved. Try again.'));
  const drop = () => run(() => remove({ data: { id: chat.id } }), () => onDeleted(chat.id), T('Nu s-a putut șterge.', 'Не удалось удалить.', 'That could not be deleted.'));
  const label = T('Acțiuni pentru conversație', 'Действия с чатом', 'Conversation actions');
  return <Dialog.Root open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="exai-actions-shade" />
      <Dialog.Content className="exai-actions-dialog" aria-describedby="exai-acc-action-description" onOpenAutoFocus={(event) => event.preventDefault()}>
        <Dialog.Title className="sr-only">{label}</Dialog.Title>
        <Dialog.Description id="exai-acc-action-description" className="sr-only">{T('Previzualizare și gestionare a conversației salvate.', 'Предпросмотр и управление сохранённым чатом.', 'Preview and manage the saved conversation.')}</Dialog.Description>
        <button type="button" className="exai-actions-close" aria-label={T('Închide meniul conversației', 'Закрыть меню чата', 'Close the conversation menu')} onClick={onClose} disabled={busy}><X /></button>
        {mode === 'actions' ? <>
          <button type="button" className="exai-chat-preview" onClick={() => onOpen(chat.id)}>
            <strong>{chat.title}</strong>
            {preview.data?.length ? preview.data.map((line) => <span key={line.id} data-role={line.role}>{line.text.slice(0, 1400)}</span>) : <span>{preview.isLoading ? T('Se încarcă…', 'Загрузка…', 'Loading…') : T('Deschide conversația', 'Открыть разговор', 'Open the conversation')}</span>}
          </button>
          <div className="exai-actions-glass" role="group" aria-label={label}>
            <small>{new Date(chat.updatedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</small>
            <button type="button" disabled={busy} onClick={() => void change({ pinned: !chat.pinned })}>{chat.pinned ? <PinOff /> : <Pin />}{chat.pinned ? T('Anulează fixarea', 'Открепить', 'Unpin') : T('Fixează', 'Закрепить', 'Pin')}</button>
            <button type="button" disabled={busy} onClick={() => { setMode('rename'); setError(''); }}><Pencil />{T('Redenumește', 'Переименовать', 'Rename')}</button>
            <button type="button" disabled={busy} onClick={() => void change({ archived: !chat.archived })}>{chat.archived ? <ArchiveRestore /> : <Archive />}{chat.archived ? T('Restaurează', 'Восстановить', 'Restore') : T('Arhivează', 'Архивировать', 'Archive')}</button>
            <button type="button" disabled={busy} className="is-danger" onClick={() => { setMode('delete'); setError(''); }}><Trash2 />{T('Șterge', 'Удалить', 'Delete')}</button>
          </div>
        </> : <form className="exai-action-form" onSubmit={(event) => { event.preventDefault(); if (!busy) void (mode === 'rename' ? change({ title: title.trim() }) : drop()); }}>
          <h2>{mode === 'rename' ? T('Redenumește', 'Переименовать', 'Rename') : T('Ștergi conversația?', 'Удалить чат?', 'Delete the conversation?')}</h2>
          {mode === 'rename' ? <label>{T('Numele conversației', 'Название чата', 'Conversation name')}<input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} /></label> : <p>{T('Conversația și mesajele vor fi șterse definitiv.', 'Чат и сообщения будут удалены навсегда.', 'The conversation and its messages will be deleted for good.')}</p>}
          <div className="exai-action-form-buttons"><button type="button" disabled={busy} onClick={() => { setMode('actions'); setError(''); }}>{T('Anulează', 'Отмена', 'Cancel')}</button><button type="submit" disabled={busy || (mode === 'rename' && !title.trim())} className={mode === 'delete' ? 'is-danger' : ''}>{busy ? T('Așteaptă…', 'Подожди…', 'Wait…') : mode === 'delete' ? T('Șterge definitiv', 'Удалить навсегда', 'Delete for good') : T('Confirmă', 'Подтвердить', 'Confirm')}</button></div>
        </form>}
        {error && <p className="exai-action-error" role="alert">{error}</p>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
