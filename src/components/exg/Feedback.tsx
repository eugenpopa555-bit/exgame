import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { Star, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { cleanFeedback, isGamePath, reviewDue, type FeedbackState } from '@/lib/feedback';
import { feedbackStatus, sendAppReview, sendFeedback } from '@/lib/feedback.functions';
import { Button } from '@/components/ui/button';
import { ChatComposer } from './ChatComposer';
import topArt from '@/assets/feedback-glass-top.webp.asset.json';
import midArt from '@/assets/feedback-glass-mid.webp.asset.json';
import bottomArt from '@/assets/feedback-glass-bot.webp.asset.json';

const REVIEW_ASKED_KEY = 'ex-review-asked';
const device = () => (typeof navigator === 'undefined' ? undefined : navigator.userAgent.slice(0, 200));

function useFeedbackStatus() {
  const { userId } = useAuth();
  const read = useServerFn(feedbackStatus);
  return useQuery({ queryKey: ['feedback-status', userId], queryFn: () => read(), enabled: !!userId, staleTime: Infinity, gcTime: Infinity, retry: false, refetchOnWindowFocus: false });
}

/** The framed window from the owner's picture, with the chat composer inside. Without onClose it cannot be left before sending. */
export function FeedbackWindow({ gate, onSent, onClose }: { gate: boolean; onSent: () => void; onClose?: () => void }) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const send = useServerFn(sendFeedback);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const failures = useRef(0);
  const submit = async () => {
    if (busy) return;
    const body = cleanFeedback(text);
    if (!body) { toast.error(L('Scrie măcar câteva cuvinte', 'Напиши хотя бы пару слов')); return; }
    setBusy(true);
    try {
      const saved = await send({ data: { body, gate, device: device() } });
      if (!saved.ok) { toast.error(saved.error === 'limit' ? L('Ai trimis deja multe mesaje azi. Încearcă mâine.', 'Сегодня уже отправлено много сообщений. Попробуй завтра.') : L('Scrie măcar câteva cuvinte', 'Напиши хотя бы пару слов')); return; }
      toast.success(L('Mulțumim! Mesajul a ajuns la administrator.', 'Спасибо! Сообщение отправлено администратору.'));
      onSent();
    } catch {
      failures.current += 1;
      toast.error(L('Mesajul nu a putut fi trimis. Încearcă din nou.', 'Не удалось отправить сообщение. Попробуй ещё раз.'));
      // A broken connection must not keep the player out of the app.
      if (gate && failures.current >= 2) onSent();
    } finally { setBusy(false); }
  };
  return createPortal(<div className="fb-gate" role="dialog" aria-modal="true" aria-label={L('Spune problema', 'Опиши проблему')}>
    <div className="fb-window">
      <div className="fb-art" aria-hidden="true">
        <img className="fb-art-top" src={topArt.url} alt="" fetchPriority="high" decoding="async" />
        <div className="fb-art-middle" style={{ backgroundImage: `url(${midArt.url})` }} />
        <img className="fb-art-bottom" src={bottomArt.url} alt="" />
      </div>
      <div className="fb-shine" aria-hidden="true" />
      {onClose && <button type="button" className="fb-close" aria-label={L('Închide', 'Закрыть')} onClick={onClose}><X /></button>}
      <div className="fb-top">
        <h2 className="fb-title">{L('Spune', 'Опиши')} <span>{L('problema', 'проблему')}</span></h2>
        <div className="fb-line" aria-hidden="true" />
      </div>
      <div className="fb-body">
        <ChatComposer value={text} onChange={setText} onSend={submit} disabled={busy} maxLength={1000} maxHeight={176} sendAlways placeholder={L('Scrie problema...', 'Напиши проблему...')} />
      </div>
      <div className="fb-bottom" aria-hidden="true" />
    </div>
  </div>, document.body);
}

/** Once per round, a signed-in player answers the entry question before using the app. */
export function FeedbackGate() {
  const { userId } = useAuth();
  const status = useFeedbackStatus();
  const client = useQueryClient();
  if (!userId || !status.data?.ask) return null;
  return <FeedbackWindow gate onSent={() => client.setQueryData<FeedbackState>(['feedback-status', userId], (now) => ({ rated: now?.rated ?? true, ask: false }))} />;
}

/** Five stars and an optional sentence; closing it changes nothing. */
export function ReviewCard({ onClose }: { onClose: () => void }) {
  const { lang } = useI18n();
  const { userId } = useAuth();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const send = useServerFn(sendAppReview);
  const client = useQueryClient();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!stars || busy) return;
    setBusy(true);
    try {
      const saved = await send({ data: { stars, body: text, device: device() } });
      if (!saved.ok) { toast.error(L('Ai trimis deja multe recenzii azi. Încearcă mâine.', 'Сегодня уже отправлено много отзывов. Попробуй завтра.')); return; }
      client.setQueryData<FeedbackState>(['feedback-status', userId], (now) => ({ ask: now?.ask ?? false, rated: true }));
      toast.success(L('Mulțumim pentru recenzie! 💜', 'Спасибо за отзыв! 💜'));
      onClose();
    } catch { toast.error(L('Recenzia nu a putut fi trimisă', 'Не удалось отправить отзыв')); }
    finally { setBusy(false); }
  };
  return createPortal(<div className="fb-review-shade" role="dialog" aria-modal="true" aria-label={L('Recenzie', 'Отзыв')}>
    <div className="fb-review">
      <button type="button" className="fb-close" aria-label={L('Închide', 'Закрыть')} onClick={onClose}><X /></button>
      <h2>{L('Îți place EX GAMING?', 'Нравится EX GAMING?')}</h2>
      <p>{L('Dă o notă aplicației — ne ajută să o facem mai bună.', 'Оцени приложение — это помогает сделать его лучше.')}</p>
      <div className="fb-stars" role="radiogroup" aria-label={L('Nota ta', 'Твоя оценка')}>
        {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" role="radio" aria-checked={stars === value} aria-label={`${value} / 5`} data-on={value <= stars} onClick={() => setStars(value)}><Star /></button>)}
      </div>
      {stars > 0 && <>
        <textarea rows={3} maxLength={1000} value={text} onChange={(event) => setText(event.target.value)} placeholder={stars === 5 ? L('Ce îți place cel mai mult? (opțional)', 'Что нравится больше всего? (необязательно)') : L('Ce ar trebui să schimbăm? (opțional)', 'Что нужно изменить? (необязательно)')} />
        <Button className="h-12 w-full rounded-full" disabled={busy} onClick={submit}>{L('Trimite recenzia', 'Отправить отзыв')}</Button>
      </>}
      <Button variant="ghost" className="h-10 w-full rounded-full text-muted-foreground" onClick={onClose}>{L('Mai târziu', 'Позже')}</Button>
    </div>
  </div>, document.body);
}

/** After a real play session, a player who has not rated the app yet is asked for stars, at most once every few days. */
export function ReviewPrompt() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const status = useFeedbackStatus();
  const [open, setOpen] = useState(false);
  const entered = useRef<number | null>(null);
  const state = status.data;
  useEffect(() => {
    if (isGamePath(path)) { entered.current ??= Date.now(); return; }
    const start = entered.current;
    entered.current = null;
    if (start === null || !state) return;
    let lastAsked = 0;
    try { lastAsked = Number(localStorage.getItem(REVIEW_ASKED_KEY)) || 0; } catch { /* Private mode: ask as if never asked. */ }
    const now = Date.now();
    if (!reviewDue({ rated: state.rated, ask: state.ask, playedMs: now - start, lastAsked, now })) return;
    try { localStorage.setItem(REVIEW_ASKED_KEY, String(now)); } catch { /* The prompt still shows once this session. */ }
    setOpen(true);
  }, [path, state]);
  return open ? <ReviewCard onClose={() => setOpen(false)} /> : null;
}

/** Settings rows: write to the administrator again, or rate the app, at any time. */
export function FeedbackSettings() {
  const { lang } = useI18n();
  const { userId } = useAuth();
  const [open, setOpen] = useState<'message' | 'review' | null>(null);
  if (!userId) return null;
  const row = 'h-auto w-full justify-between rounded-none px-5 py-3.5 text-sm';
  return <>
    <Button variant="ghost" className={row} onClick={() => setOpen('message')}>{lang === 'ru' ? 'Написать, что не работает' : 'Scrie ce nu merge'}<span aria-hidden>›</span></Button>
    <Button variant="ghost" className={row} onClick={() => setOpen('review')}>{lang === 'ru' ? 'Оценить приложение' : 'Dă o notă aplicației'}<span aria-hidden>★</span></Button>
    {open === 'message' && <FeedbackWindow gate={false} onSent={() => setOpen(null)} onClose={() => setOpen(null)} />}
    {open === 'review' && <ReviewCard onClose={() => setOpen(null)} />}
  </>;
}
