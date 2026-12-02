import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { Clapperboard, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { signedUrl } from '@/lib/storage';
import { resumableUpload } from '@/lib/resumable-upload';
import { beginSocial, publishSocial } from '@/lib/social.functions';
import { linkWinPost } from '@/lib/wallet.functions';
import { WIN_VIDEO_HEIGHT, WIN_VIDEO_WIDTH, canRecordWinVideo, drawWinFrame, loadWinAvatar, loadWinFonts, recordWinVideo, winCaption, type WinVideoInput } from '@/lib/win-video';

/** Offers the withdrawing player a short win clip, made on the phone and published as a normal post in their language. */
export function WinPublish({ withdrawal, onClose, onPublished }: { withdrawal: { id: string; amount: number }; onClose: () => void; onPublished: () => void }) {
  const { profile } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const begin = useServerFn(beginSocial), publish = useServerFn(publishSocial), link = useServerFn(linkWinPost);
  const client = useQueryClient();
  const canvas = useRef<HTMLCanvasElement>(null);
  const avatar = useRef<ImageBitmap | null>(null);
  const made = useRef<{ file?: File; item?: string }>({});
  const [stage, setStage] = useState<'idle' | 'recording' | 'uploading' | 'publishing'>('idle');
  const [percent, setPercent] = useState(0);
  const [supported, setSupported] = useState(true);
  const input: WinVideoInput = { nickname: profile?.ff_nickname ?? '', uid: profile?.ff_uid ?? null, amount: withdrawal.amount, lang };
  const frame = useRef(input); frame.current = input;
  useEffect(() => {
    let live = true;
    setSupported(canRecordWinVideo());
    const paint = () => { const ctx = canvas.current?.getContext('2d'); if (ctx && live) drawWinFrame(ctx, 6.5, frame.current, avatar.current); };
    paint();
    void loadWinFonts(frame.current).then(paint);
    void (async () => {
      const url = profile?.avatar_url ? await signedUrl('avatars', profile.avatar_url).catch(() => null) : null;
      const image = await loadWinAvatar(url);
      if (!live) { image?.close(); return; }
      avatar.current = image; paint();
    })();
    return () => { live = false; };
  }, [profile?.avatar_url, lang, withdrawal.amount]);
  useEffect(() => () => { avatar.current?.close(); }, []);
  const busy = stage !== 'idle';
  const run = async () => {
    if (busy || !canvas.current) return;
    try {
      if (!made.current.item) {
        if (!made.current.file) { setStage('recording'); setPercent(0); made.current.file = await recordWinVideo(canvas.current, frame.current, avatar.current, setPercent); }
        const file = made.current.file;
        setStage('uploading'); setPercent(0);
        const draft = await begin({ data: { kind: 'post', mime: file.type === 'video/mp4' ? 'video/mp4' : 'video/webm', bytes: file.size } });
        await resumableUpload('social-media', draft.path, file, file.type, setPercent);
        setStage('publishing');
        await publish({ data: { id: draft.id, kind: 'post', description: winCaption(frame.current.nickname, withdrawal.amount, lang) } });
        made.current.item = draft.id;
      }
      setStage('publishing');
      await link({ data: { withdrawal: withdrawal.id, item: made.current.item } });
      await client.invalidateQueries({ queryKey: ['social'] });
      toast.success(L('Câștigul tău este la postări', 'Твой выигрыш опубликован в постах'));
      onPublished();
    } catch {
      toast.error(L('Videoul nu a fost publicat. Încearcă din nou.', 'Видео не опубликовано. Попробуй ещё раз.'));
    } finally { setStage('idle'); }
  };
  return <div className="absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-background/95 p-5" role="dialog" aria-modal="true" aria-label={L('Publică câștigul', 'Опубликовать выигрыш')}>
    <section className="w-full max-w-sm space-y-4 rounded-lg border border-gold/60 bg-card p-5">
      <div className="flex items-center justify-between gap-3"><h3 className="min-w-0 font-display">{L('Publică câștigul', 'Опубликовать выигрыш')}</h3><Button variant="ghost" size="icon" disabled={busy} aria-label={L('Nu acum', 'Не сейчас')} onClick={onClose}><X /></Button></div>
      <p className="text-sm text-muted-foreground">{L(`Facem un video cu profilul tău și cei ${withdrawal.amount} 💎 și îl punem la postări, pentru toți jucătorii.`, `Сделаем видео с твоим профилем и ${withdrawal.amount} 💎 и опубликуем его в постах для всех игроков.`)}</p>
      <canvas ref={canvas} width={WIN_VIDEO_WIDTH} height={WIN_VIDEO_HEIGHT} className="mx-auto block h-[42vh] max-h-96 w-auto rounded-md border border-border" aria-label={L('Previzualizare video', 'Предпросмотр видео')} />
      {busy && <p role="status" className="text-center text-sm text-secondary">{stage === 'recording' ? `${L('Se creează videoul', 'Создаём видео')}… ${percent}%` : stage === 'uploading' ? `${L('Se încarcă', 'Загрузка')}… ${percent}%` : `${L('Se publică', 'Публикуем')}…`}</p>}
      {!supported && <p role="alert" className="text-sm text-destructive">{L('Acest telefon nu poate crea videoul. Încearcă din aplicația actualizată sau din Chrome.', 'Этот телефон не может создать видео. Попробуй в обновлённом приложении или в Chrome.')}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" disabled={busy} onClick={onClose}>{L('Nu acum', 'Не сейчас')}</Button>
        <Button disabled={busy || !supported} onClick={() => void run()}><Clapperboard />{L('Publică', 'Опубликовать')}</Button>
      </div>
    </section>
  </div>;
}
