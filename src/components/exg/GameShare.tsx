import { Share2, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';

export function GameShare({ path, title, image }: { path: string; title: string; image: string }) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = `https://exgame.app${path}`;
  const text = ru ? `Сыграй со мной в ${title} в EX GAMING! 🎮` : `Joacă ${title} cu mine în EX GAMING! 🎮`;
  const label = ru ? 'Поделиться игрой' : 'Distribuie jocul';
  const share = async () => {
    if (!navigator.share) { setOpen(true); return; }
    try { await navigator.share({ title, text, url }); }
    catch (e) { if (!(e instanceof Error && e.name === 'AbortError')) setOpen(true); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${text}\n${url}`); setCopied(true); }
    catch { toast.error(ru ? 'Скопируй ссылку ниже.' : 'Copiază linkul de mai jos.'); }
  };
  return <>
    <Button type="button" size="icon" variant="secondary" className="game-share absolute right-2 top-2 z-20 h-9 w-9 rounded-full shadow-lg" aria-label={label} title={label} onClick={share}><Share2 aria-hidden /></Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-[320px]">
        <DialogHeader><DialogTitle>{label}</DialogTitle></DialogHeader>
        <img src={image} alt={title} className="w-full rounded border border-border" />
        <p className="text-sm">{text}</p>
        <Input readOnly value={url} aria-label={label} onFocus={e => e.currentTarget.select()} />
        <Button onClick={copy}>{copied ? <Check /> : <Copy />}{copied ? (ru ? 'Скопировано' : 'Copiat') : (ru ? 'Копировать ссылку' : 'Copiază linkul')}</Button>
      </DialogContent>
    </Dialog>
  </>;
}
