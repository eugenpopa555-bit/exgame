import { useState } from 'react';
import { Share2, Copy, X } from 'lucide-react';
import { siTelegram, siWhatsapp, siFacebook, siVk, siX, siInstagram, siTiktok } from 'simple-icons';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import type { MusicTrack } from '@/lib/music';
import { musicCoverUrl, musicShareUrl } from '@/lib/music-share';

export function MusicShare({ track }: { track: MusicTrack }) {
  const { lang } = useI18n(); const ru = lang === 'ru';
  const [open, setOpen] = useState(false); const [notice, setNotice] = useState('');
  const url = musicShareUrl(track);
  const platforms = [siTelegram, siWhatsapp, siFacebook, siVk, siX, siInstagram, siTiktok];
  async function share(name: string) {
    const u = encodeURIComponent(url); const text = encodeURIComponent(`${track.title}${track.channelTitle ? ` — ${track.channelTitle}` : ''}\n🎵 EX GAMING`);
    const links: Record<string, string> = { Telegram: `https://t.me/share/url?url=${u}&text=${text}`, WhatsApp: `https://wa.me/?text=${text}%20${u}`, Facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}`, VK: `https://vk.com/share.php?url=${u}&title=${text}`, X: `https://twitter.com/intent/tweet?url=${u}&text=${text}` };
    if (links[name]) { window.open(links[name], '_blank', 'noopener,noreferrer'); return; }
    if (navigator.share && name !== 'copy') {
      try { await navigator.share({ title: `${track.title} · EX GAMING`, text: `${track.title}\n${track.channelTitle}\n🎵 EX GAMING`, url }); return; }
      catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); setNotice(ru ? 'Ссылка скопирована' : 'Link copiat'); }
    catch { setNotice(ru ? 'Не удалось скопировать ссылку' : 'Nu s-a putut copia linkul'); }
  }
  return <>
    <Button variant="ghost" size="icon" aria-label={`${ru ? 'Поделиться' : 'Distribuie'} ${track.title}`} onClick={() => setOpen(true)}><Share2 /></Button>
    {open && <div className="fixed inset-0 z-[120] flex items-end bg-background/80" onClick={() => setOpen(false)}>
      <section role="dialog" aria-modal="true" aria-label={ru ? 'Поделиться песней' : 'Distribuie piesa'} className="w-full border-t border-border bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center gap-3"><h2 className="min-w-0 flex-1 break-words font-semibold">{track.title}</h2><Button variant="ghost" size="icon" aria-label={ru ? 'Закрыть' : 'Închide'} onClick={() => setOpen(false)}><X /></Button></div>
        <div className="mx-auto mb-4 flex max-w-md items-center gap-3 border border-border p-3 rounded-lg"><img src={musicCoverUrl(track.videoId)} alt={track.title} width={80} height={80} className="h-20 w-20 shrink-0 rounded-md object-cover" /><div className="min-w-0"><p className="text-xs font-semibold text-primary">EX GAMING · {ru ? 'Музыка' : 'Muzică'}</p><p className="mt-1 break-words font-semibold">{track.title}</p><p className="text-sm text-muted-foreground">{track.channelTitle}</p></div></div>
        <input readOnly aria-label={ru ? 'Ссылка EX GAMING' : 'Link EX GAMING'} value={url} className="mb-4 w-full rounded-md border border-input bg-muted px-3 py-2 text-xs" />
        <div className="flex gap-3 overflow-x-auto pb-3">{platforms.map(icon => <Button key={icon.title} variant="ghost" className="h-auto w-16 shrink-0 flex-col gap-2 px-0" aria-label={`${ru ? 'Поделиться через' : 'Distribuie pe'} ${icon.title}`} onClick={() => void share(icon.title)}><span className="grid h-12 w-12 place-items-center rounded-full bg-muted text-foreground"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden><path d={icon.path} /></svg></span><span className="text-xs">{icon.title}</span></Button>)}<Button variant="ghost" className="h-auto w-16 shrink-0 flex-col gap-2 px-0" onClick={() => void share('copy')}><Copy />{ru ? 'Копировать' : 'Copiază'}</Button></div>
        {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      </section>
    </div>}
  </>;
}