import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';

/** Copies an answer on HTTPS and on older phone browsers through a one-tap fallback. */
export async function copyAiText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* Some Android webviews expose the clipboard but refuse it; use the fallback below. */ }
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.style.position = 'fixed';
  field.style.opacity = '0';
  field.style.pointerEvents = 'none';
  document.body.appendChild(field);
  field.focus();
  field.select();
  let copied = false;
  try { copied = document.execCommand('copy'); } catch { /* The player can still select the answer manually. */ }
  field.remove();
  return copied;
}

export function AiCopyButton({ body, ru, own = false }: { body: string; ru: boolean; own?: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const copy = async () => {
    if (timer.current) clearTimeout(timer.current);
    if (await copyAiText(body)) {
      setCopied(true);
      toast.success(own ? (ru ? 'Сообщение скопировано' : 'Mesaj copiat') : (ru ? 'Ответ скопирован' : 'Răspuns copiat'));
      timer.current = setTimeout(() => setCopied(false), 2000);
    } else {
      setCopied(false);
      toast.error(ru ? 'Не удалось скопировать. Выдели текст вручную.' : 'Nu am putut copia. Selectează textul manual.');
    }
  };
  const label = own
    ? copied ? (ru ? 'Моё сообщение скопировано' : 'Mesajul meu copiat') : (ru ? 'Копировать моё сообщение' : 'Copiază mesajul meu')
    : copied ? (ru ? 'Ответ скопирован' : 'Mesaj copiat') : (ru ? 'Копировать ответ' : 'Copiază mesajul');
  return <button type="button" className={own ? 'exai-copy exai-copy-own' : 'exai-copy'} aria-label={label} title={label} onClick={() => void copy()}>
    {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
    <span>{copied ? (ru ? 'Скопировано' : 'Copiat') : (ru ? 'Копировать' : 'Copiază')}</span>
  </button>;
}
