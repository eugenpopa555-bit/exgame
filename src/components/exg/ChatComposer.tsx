import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Send, Smile } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

export function ChatComposer({ value, onChange, onSend, onPhoto, disabled = false, maxLength = 2000 }: {
  value: string; onChange: (value: string) => void; onSend: () => void;
  onPhoto?: ((file: File | undefined) => void) | undefined; disabled?: boolean; maxLength?: number;
}) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const input = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [emoji, setEmoji] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => {
      document.documentElement.style.setProperty('--chat-height', `${viewport?.height ?? window.innerHeight}px`);
      document.documentElement.style.setProperty('--chat-top', `${viewport?.offsetTop ?? 0}px`);
    };
    resize();
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    window.addEventListener('resize', resize);
    return () => {
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
      window.removeEventListener('resize', resize);
    };
  }, []);
  useEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, 112)}px`;
  }, [value]);
  return <div className="chat-composer-wrap">
    {emoji && <div className="flex flex-wrap gap-1 pb-2">{['😀','😂','❤️','👍','🔥','🤝','💎','🎮'].map(e => <Button key={e} variant="ghost" size="icon" type="button" onClick={() => { onChange(value + e); input.current?.focus(); }}>{e}</Button>)}</div>}
    <form className="chat-composer" onSubmit={e => { e.preventDefault(); onSend(); }}>
      {onPhoto && <>
        <Button type="button" size="icon" className="chat-camera" disabled={disabled} aria-label={ru ? 'Сделать фото' : 'Fă o poză'} onClick={() => camera.current?.click()}><Camera /></Button>
        <input ref={camera} hidden disabled={disabled} type="file" accept="image/*" capture="environment" onChange={e => { const photo = e.target.files?.[0]; if (photo) onPhoto(photo); e.target.value = ''; }} />
        <input ref={file} hidden disabled={disabled} type="file" accept="image/*" onChange={e => { const photo = e.target.files?.[0]; if (photo) onPhoto(photo); e.target.value = ''; }} />
      </>}
      <textarea ref={input} rows={1} value={value} disabled={disabled} maxLength={maxLength} placeholder={ru ? 'Сообщение…' : 'Mesaj…'} aria-label={ru ? 'Сообщение' : 'Mesaj'} onChange={e => onChange(e.target.value)} onFocus={() => setEmoji(false)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSend(); } }} />
      {!value.trim() && onPhoto && <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label={ru ? 'Галерея' : 'Galerie'} onClick={() => file.current?.click()}><ImagePlus /></Button>}
      <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label="Emoji" aria-expanded={emoji} onClick={() => setEmoji(!emoji)}><Smile /></Button>
      {value.trim() && <Button type="submit" variant="ghost" size="icon" disabled={disabled} aria-label={ru ? 'Отправить' : 'Trimite'} className="text-primary"><Send /></Button>}
    </form>
  </div>;
}