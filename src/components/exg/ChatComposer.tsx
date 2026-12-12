import { useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowUp, Camera, Image as ImageIcon, Mic, Plus, Smile } from 'lucide-react';
import { toast } from 'sonner';
import { useVoiceRecorder, VoiceRecorderBar, type VoiceClip } from './VoiceMessage';
import { Button } from '@/components/ui/button';
import { createPortal } from 'react-dom';
import { useI18n } from '@/lib/i18n';

/** Keeps --chat-height/--chat-top equal to the visible area, so a composer stays above the phone keyboard. */
export function useChatViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => {
      document.documentElement.style.setProperty('--chat-height', `${viewport?.height ?? window.innerHeight}px`);
      document.documentElement.style.setProperty('--chat-top', `${viewport?.offsetTop ?? 0}px`);
    };
    resize();
    // Some phones report the keyboard late or not at all: re-measure while it slides in and keep the field in view.
    let timers: number[] = [];
    const settle = (event: FocusEvent) => {
      timers.forEach(clearTimeout);
      const field = event.type === 'focusin' && event.target instanceof HTMLElement && event.target.matches('textarea, input') ? event.target : null;
      timers = [60, 180, 350, 600].map((ms) => window.setTimeout(() => { resize(); if (ms === 350) field?.scrollIntoView({ block: 'nearest' }); }, ms));
    };
    document.addEventListener('focusin', settle);
    document.addEventListener('focusout', settle);
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    window.addEventListener('resize', resize);
    return () => {
      timers.forEach(clearTimeout);
      document.removeEventListener('focusin', settle);
      document.removeEventListener('focusout', settle);
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
      window.removeEventListener('resize', resize);
    };
  }, []);
}

export function ChatComposer({ value, onChange, onSend, onPhoto, onVoice, uploadProgress, sendLabel, disabled = false, maxLength = 2000, allowVideo = false, fieldRef, placeholder, sendAlways = false, maxHeight = 112 }: {
  /** How tall the field may grow before it scrolls; the stylesheet must allow the same height. */
  maxHeight?: number;
  /** Replaces the default "Mesaj…" hint. */
  placeholder?: string;
  /** Keeps the send arrow visible (disabled while empty) and drops the emoji button. */
  sendAlways?: boolean;
  /** Lets the chat focus the field when a reply starts. */
  fieldRef?: RefObject<HTMLTextAreaElement | null> | undefined;
  value: string; onChange: (value: string) => void; onSend: () => void;
  onPhoto?: ((file: File | undefined) => void) | undefined; disabled?: boolean; maxLength?: number;
  uploadProgress?: number | null;
  /** Shows the microphone in place of the emoji button; the caller uploads and sends the clip. */
  onVoice?: ((clip: VoiceClip) => Promise<void>) | undefined;
  sendLabel?: string;
  /** The gallery also offers videos; the caller receives them through onPhoto. */
  allowVideo?: boolean;
}) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const input = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [emoji, setEmoji] = useState(false);
  const [menu, setMenu] = useState(false);
  useChatViewport();
  const voice = useVoiceRecorder(async (clip) => { await onVoice?.(clip); }, (kind) => toast.error(kind === 'denied'
    ? (ru ? 'Разрешите доступ к микрофону, чтобы записать сообщение' : 'Permite accesul la microfon ca să înregistrezi mesajul')
    : kind === 'short' ? (ru ? 'Сообщение слишком короткое' : 'Mesajul este prea scurt')
    : (ru ? 'Запись голоса недоступна на этом устройстве' : 'Înregistrarea vocală nu este disponibilă pe acest dispozitiv')));
  const hold = () => {
    void voice.start();
    const up = () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', drop); voice.lift(); };
    const drop = () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', drop); };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', drop);
  };
  useEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, maxHeight)}px`;
  }, [value, maxHeight]);
  return <div className="chat-composer-wrap">
    {uploadProgress != null && createPortal(<div className="fixed inset-0 z-[200] grid place-items-center bg-background/90" role="status" aria-live="polite"><div role="progressbar" aria-label={ru ? 'Загрузка фото' : 'Încărcare poză'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={uploadProgress} className="relative grid h-28 w-28 place-items-center"><svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" strokeWidth="5" className="text-muted"/><circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" strokeWidth="5" strokeDasharray="276.46" strokeDashoffset={276.46 * (1 - uploadProgress / 100)} className="text-primary"/></svg><strong className="text-xl">{uploadProgress}%</strong></div></div>, document.body)}
    {emoji && <div className="flex flex-wrap gap-1 pb-2">{['😀','😂','❤️','👍','🔥','🤝','💎','🎮'].map(e => <Button key={e} variant="ghost" size="icon" type="button" onClick={() => { onChange(value + e); input.current?.focus(); }}>{e}</Button>)}</div>}
    {menu && onPhoto && <>
      <button type="button" className="chat-menu-shade" aria-label={ru ? 'Закрыть меню' : 'Închide meniul'} onClick={() => setMenu(false)} />
      <div className="chat-menu" role="menu">
        <button type="button" role="menuitem" onClick={() => { setMenu(false); camera.current?.click(); }}><span><Camera /></span>{ru ? 'Камера' : 'Cameră'}</button>
        <button type="button" role="menuitem" onClick={() => { setMenu(false); file.current?.click(); }}><span><ImageIcon /></span>{allowVideo ? (ru ? 'Фото и видео' : 'Poze și video') : (ru ? 'Фото' : 'Poze')}</button>
      </div>
    </>}
    {voice.phase !== 'idle' ? <VoiceRecorderBar voice={voice} /> : <form className="chat-composer" data-open={!!value.trim()} onSubmit={e => { e.preventDefault(); onSend(); }}>
      {onPhoto && <>
        <Button type="button" variant="ghost" size="icon" className="chat-plus" disabled={disabled} aria-label={ru ? 'Добавить фото' : 'Adaugă o poză'} aria-haspopup="menu" aria-expanded={menu} onClick={() => { setEmoji(false); setMenu(!menu); }}><Plus /></Button>
        <input ref={camera} hidden disabled={disabled} type="file" accept="image/*" capture="environment" onChange={e => { const photo = e.target.files?.[0]; if (photo) onPhoto(photo); e.target.value = ''; }} />
        <input ref={file} hidden disabled={disabled} type="file" accept={allowVideo ? "image/*,video/*" : "image/*"} onChange={e => { const photo = e.target.files?.[0]; if (photo) onPhoto(photo); e.target.value = ''; }} />
      </>}
      <textarea ref={(el) => { input.current = el; if (fieldRef) fieldRef.current = el; }} rows={1} value={value} disabled={disabled} maxLength={maxLength} placeholder={placeholder ?? (ru ? 'Сообщение…' : 'Mesaj…')} aria-label={ru ? 'Сообщение' : 'Mesaj'} onChange={e => onChange(e.target.value)} onFocus={() => { setEmoji(false); setMenu(false); }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSend(); } }} />
      {!sendLabel && !value.trim() && onVoice && <Button type="button" variant="ghost" size="icon" className="chat-mic" disabled={disabled} aria-label={ru ? 'Голосовое сообщение' : 'Mesaj vocal'} onContextMenu={e => e.preventDefault()} onPointerDown={e => { if (e.button) return; setMenu(false); setEmoji(false); hold(); }} onClick={e => { if (e.detail === 0) void voice.start(); }}><Mic /></Button>}
      {!sendLabel && !sendAlways && !value.trim() && !onVoice && <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label="Emoji" aria-expanded={emoji} onClick={() => { setMenu(false); setEmoji(!emoji); }}><Smile /></Button>}
      {sendLabel ? <Button type="submit" disabled={disabled || !value.trim()} aria-label={ru ? 'Отправить' : 'Trimite'} className="chat-labeled-send">{sendLabel}</Button> : (sendAlways || value.trim()) && <Button type="submit" variant="ghost" size="icon" disabled={disabled || !value.trim()} aria-label={ru ? 'Отправить' : 'Trimite'} className="chat-send"><ArrowUp /></Button>}
    </form>}
  </div>;
}