import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as Dialog from '@radix-ui/react-dialog';
import { Archive, ArchiveRestore, LockKeyhole, Pencil, Pin, PinOff, Trash2, Unlock, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { AI_BUCKET, parseAttachments, validAiCode, type AiThread } from '@/lib/ex-ai';

type Props = { thread: AiThread | null; userId: string; ru: boolean; initialUnlock: boolean; onClose: () => void; onOpen: (id: string) => void; onChanged: () => void; onDeleted: (id: string) => void; onProtected: (id: string) => void };

/** An owner-only preview and action sheet; protected history is never fetched before code verification. */
export function AiThreadMenu({ thread, userId, ru, initialUnlock, onClose, onOpen, onChanged, onDeleted, onProtected }: Props) {
  const [mode, setMode] = useState<'actions' | 'rename' | 'delete' | 'set' | 'unlock' | 'remove'>(initialUnlock ? 'unlock' : 'actions');
  const [title, setTitle] = useState(thread?.title ?? '');
  const [code, setCode] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const preview = useQuery({
    queryKey: ['ai-thread-preview', userId, thread?.id], enabled: !!thread && !thread.locked,
    queryFn: async () => {
      const { data, error } = await supabase.from('ai_messages').select('body, role').eq('thread_id', thread!.id).order('created_at', { ascending: false }).limit(4);
      if (error) throw error;
      return [...data].reverse();
    },
  });
  if (!thread) return null;
  const choose = (next: typeof mode) => { setMode(next); setError(''); setCode(''); setRepeat(''); };
  const change = async (patch: { pinned?: boolean; archived?: boolean; title?: string }) => {
    setBusy(true);
    const { error } = await supabase.from('ai_threads').update(patch).eq('id', thread.id);
    setBusy(false);
    if (error) { setError(ru ? 'Не удалось сохранить. Попробуй ещё раз.' : 'Nu s-a putut salva. Încearcă din nou.'); return; }
    onChanged(); onClose();
  };
  const remove = async () => {
    setBusy(true);
    const { data: rows } = await supabase.from('ai_messages').select('attachments').eq('thread_id', thread.id);
    const { error } = await supabase.from('ai_threads').delete().eq('id', thread.id);
    setBusy(false);
    if (error) { setError(ru ? 'Не удалось удалить.' : 'Nu s-a putut șterge.'); return; }
    const paths = (rows ?? []).flatMap((row) => parseAttachments(row.attachments, userId).map((file) => file.path));
    if (paths.length) void supabase.storage.from(AI_BUCKET).remove(paths);
    onChanged(); onDeleted(thread.id); onClose();
  };
  const verify = async () => {
    if (!validAiCode(code) || (mode === 'set' && code !== repeat)) { setError(ru ? 'Введи 6 цифр. Коды должны совпадать.' : 'Introdu 6 cifre. Codurile trebuie să coincidă.'); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc('ai_thread_code', { p_thread: thread.id, p_action: mode, p_code: code });
    setBusy(false); setCode(''); setRepeat('');
    if (error || data !== 'ok') { setError(data === 'blocked' ? (ru ? 'Слишком много попыток. Попробуй через 15 минут.' : 'Prea multe încercări. Încearcă peste 15 minute.') : (ru ? 'Неверный код или доступ недоступен.' : 'Cod greșit sau acces indisponibil.')); return; }
    onChanged();
    if (mode === 'unlock') { onOpen(thread.id); return; }
    if (mode === 'set') onProtected(thread.id);
    toast.success(mode === 'set' ? (ru ? 'Чат защищён кодом.' : 'Conversația este protejată cu cod.') : (ru ? 'Защита отключена.' : 'Protecția a fost eliminată.'));
    onClose();
  };
  const heading = mode === 'rename' ? (ru ? 'Переименовать' : 'Redenumește') : mode === 'delete' ? (ru ? 'Удалить чат?' : 'Ștergi conversația?') : mode === 'set' ? (ru ? 'Защитить кодом' : 'Protejează cu cod') : mode === 'unlock' ? (ru ? 'Разблокировать чат' : 'Deblochează conversația') : mode === 'remove' ? (ru ? 'Убрать защиту' : 'Elimină protecția') : thread.title;
  return <Dialog.Root open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="exai-actions-shade" />
      <Dialog.Content className="exai-actions-dialog" aria-describedby="exai-action-description" onOpenAutoFocus={(event) => event.preventDefault()}>
        <Dialog.Title className="sr-only">{ru ? 'Действия с чатом' : 'Acțiuni pentru conversație'}</Dialog.Title>
        <Dialog.Description id="exai-action-description" className="sr-only">{ru ? 'Предпросмотр и управление сохранённым чатом.' : 'Previzualizare și gestionare a conversației salvate.'}</Dialog.Description>
        <button type="button" className="exai-actions-close" aria-label={ru ? 'Закрыть меню чата' : 'Închide meniul conversației'} onClick={onClose} disabled={busy}><X /></button>
        {mode === 'actions' ? <>
          <button type="button" className="exai-chat-preview" onClick={() => thread.locked ? choose('unlock') : onOpen(thread.id)}>
            <strong>{thread.title || (ru ? 'Новый чат' : 'Chat nou')}</strong>
            {thread.locked ? <span className="exai-preview-locked"><LockKeyhole />{ru ? 'Чат защищён кодом' : 'Conversație protejată cu cod'}</span> : preview.data?.length ? preview.data.map((message, index) => <span key={index} data-role={message.role}>{message.body.slice(0, 1400)}</span>) : <span>{preview.isLoading ? (ru ? 'Загрузка…' : 'Se încarcă…') : (ru ? 'Открыть разговор' : 'Deschide conversația')}</span>}
          </button>
          <div className="exai-actions-glass" role="group" aria-label={ru ? 'Действия с чатом' : 'Acțiuni pentru conversație'}>
            <small>{new Date(thread.updated_at).toLocaleTimeString(ru ? 'ru' : 'ro', { hour: '2-digit', minute: '2-digit' })}</small>
            <button type="button" disabled={busy} onClick={() => void change({ pinned: !thread.pinned })}>{thread.pinned ? <PinOff /> : <Pin />}{thread.pinned ? (ru ? 'Открепить' : 'Anulează fixarea') : (ru ? 'Закрепить' : 'Fixează')}</button>
            <button type="button" disabled={busy} onClick={() => choose('rename')}><Pencil />{ru ? 'Переименовать' : 'Redenumește'}</button>
            <button type="button" disabled={busy} onClick={() => choose(thread.locked ? 'remove' : 'set')}>{thread.locked ? <Unlock /> : <LockKeyhole />}{thread.locked ? (ru ? 'Убрать защиту' : 'Elimină protecția') : (ru ? 'Заблокировать чат' : 'Blochează conversația')}</button>
            <button type="button" disabled={busy} onClick={() => void change({ archived: !thread.archived })}>{thread.archived ? <ArchiveRestore /> : <Archive />}{thread.archived ? (ru ? 'Восстановить' : 'Restaurează') : (ru ? 'Архивировать' : 'Arhivează')}</button>
            <button type="button" disabled={busy} className="is-danger" onClick={() => choose('delete')}><Trash2 />{ru ? 'Удалить' : 'Șterge'}</button>
          </div>
        </> : <form className="exai-action-form" onSubmit={(event) => { event.preventDefault(); if (!busy) void (mode === 'rename' ? change({ title: title.trim() }) : mode === 'delete' ? remove() : verify()); }}>
          <h2>{heading}</h2>
          {mode === 'rename' ? <label>{ru ? 'Название чата' : 'Numele conversației'}<input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} /></label> : mode === 'delete' ? <p>{ru ? 'Чат и сообщения будут удалены навсегда.' : 'Conversația și mesajele vor fi șterse definitiv.'}</p> : <>
            <p>{mode === 'set' ? (ru ? 'Придумай код из 6 цифр. Запомни его: восстановление кода недоступно.' : 'Alege un cod de 6 cifre. Reține-l: recuperarea codului nu este disponibilă.') : (ru ? 'Введи свой код из 6 цифр.' : 'Introdu codul tău de 6 cifre.')}</p>
            <label>{ru ? 'Код' : 'Cod'}<input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} /></label>
            {mode === 'set' && <label>{ru ? 'Повтори код' : 'Repetă codul'}<input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={repeat} onChange={(event) => setRepeat(event.target.value.replace(/\D/g, ''))} /></label>}
          </>}
          <div className="exai-action-form-buttons"><button type="button" disabled={busy} onClick={() => initialUnlock ? onClose() : choose('actions')}>{ru ? 'Отмена' : 'Anulează'}</button><button type="submit" disabled={busy || (mode === 'rename' && !title.trim())} className={mode === 'delete' ? 'is-danger' : ''}>{busy ? (ru ? 'Подожди…' : 'Așteaptă…') : mode === 'delete' ? (ru ? 'Удалить навсегда' : 'Șterge definitiv') : (ru ? 'Подтвердить' : 'Confirmă')}</button></div>
        </form>}
        {error && <p className="exai-action-error" role="alert">{error}</p>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}