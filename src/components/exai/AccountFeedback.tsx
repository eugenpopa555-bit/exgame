import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowUp, Bug, Heart, Lightbulb } from 'lucide-react';
import { toast } from 'sonner';
import { exaiSendFeedback } from '@/lib/exai-feedback.functions';
import { FEEDBACK_KINDS, FEEDBACK_LABEL, FEEDBACK_MAX, FEEDBACK_MIN, feedbackText, type FeedbackKind } from '@/lib/exai-feedback';
import type { AccountUi } from '@/lib/exai-account';
import { GlassOverlay } from './GlassOverlay';
import type { Words } from './GuestAi';

const ICON = { like: Heart, wish: Lightbulb, problem: Bug } as const;
const HINT: Record<FeedbackKind, [string, string, string]> = {
  like: ['Scrie ce îți place la EX AI…', 'Напиши, что тебе нравится в EX AI…', 'Write what you like about EX AI…'],
  wish: ['Scrie ce ai vrea să adăugăm…', 'Напиши, что нам добавить…', 'Write what you would like us to add…'],
  problem: ['Scrie ce nu merge și unde s-a întâmplat…', 'Напиши, что не работает и где это случилось…', 'Write what does not work and where it happened…'],
};

/** The window where an account holder writes to the owner: what they like, what to add, or a problem. */
export function AccountFeedback({ start, ui, T, onClose }: { start: FeedbackKind; ui: AccountUi; T: Words; onClose: () => void }) {
  const send = useServerFn(exaiSendFeedback);
  const [kind, setKind] = useState<FeedbackKind>(start);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const ready = feedbackText(text).length >= FEEDBACK_MIN && !busy;
  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const reply = await send({ data: { kind, text, lang: ui, device: typeof navigator === 'undefined' ? '' : navigator.userAgent.slice(0, 300) } });
      if (reply.ok) { setSent(true); setText(''); return; }
      toast.error(reply.error === 'limit' ? T('Ai trimis destule mesaje azi. Încearcă mâine.', 'Сегодня уже отправлено достаточно сообщений. Попробуй завтра.', 'You have sent enough messages today. Try again tomorrow.')
        : reply.error === 'short' ? T('Scrie puțin mai mult.', 'Напиши чуть больше.', 'Write a little more.')
        : reply.error === 'closed' ? T('Conectează-te din nou și trimite încă o dată.', 'Войди снова и отправь ещё раз.', 'Sign in again and send it once more.')
        : T('Mesajul nu s-a trimis. Încearcă din nou.', 'Сообщение не отправилось. Попробуй ещё раз.', 'The message was not sent. Try again.'));
    } catch { toast.error(T('Mesajul nu s-a trimis. Verifică internetul.', 'Сообщение не отправилось. Проверь интернет.', 'The message was not sent. Check your internet connection.')); }
    finally { setBusy(false); }
  };
  return <GlassOverlay label={T('Scrie-ne', 'Напиши нам', 'Write to us')} closeLabel={T('Înapoi', 'Назад', 'Back')} onClose={onClose}>
    <div className="exglass-body exfb">
      {sent ? <div className="exfb-done" role="status">
        <span className="exfb-done-mark"><Heart aria-hidden="true" /></span>
        <h2>{T('Mulțumim! Mesajul a ajuns la noi.', 'Спасибо! Сообщение дошло до нас.', 'Thank you! Your message reached us.')}</h2>
        <p>{T('Îl citim și ținem cont de el.', 'Мы его прочитаем и учтём.', 'We read it and take it into account.')}</p>
        <div className="exfb-row"><button type="button" className="exglass-pill" onClick={() => setSent(false)}>{T('Mai scriu ceva', 'Написать ещё', 'Write something else')}</button><button type="button" className="exglass-pill exfb-main" onClick={onClose}>{T('Gata', 'Готово', 'Done')}</button></div>
      </div> : <>
        <h2>{T('Ce vrei să ne spui?', 'Что ты хочешь нам сказать?', 'What would you like to tell us?')}</h2>
        <div className="exfb-kinds" role="radiogroup" aria-label={T('Felul mesajului', 'Тип сообщения', 'Kind of message')}>
          {FEEDBACK_KINDS.map((id) => { const Icon = ICON[id]; return <button key={id} type="button" role="radio" aria-checked={kind === id} data-kind={id} className="exfb-kind" onClick={() => setKind(id)}><Icon aria-hidden="true" /><span>{T(...FEEDBACK_LABEL[id])}</span></button>; })}
        </div>
        <form className="exfb-box" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <textarea className="exfb-text" value={text} maxLength={FEEDBACK_MAX} rows={5} placeholder={T(...HINT[kind])} aria-label={T(...HINT[kind])} onChange={(e) => setText(e.currentTarget.value)} />
          <div className="exfb-foot"><small>{text.length}/{FEEDBACK_MAX}</small><button type="submit" className="exfb-send" disabled={!ready} aria-busy={busy} aria-label={busy ? T('Se trimite…', 'Отправка…', 'Sending…') : T('Trimite', 'Отправить', 'Send')}><ArrowUp aria-hidden="true" /></button></div>
        </form>
        <p className="exfb-note">{T('Mesajul ajunge la echipa EX AI împreună cu adresa contului tău și modelul telefonului, ca să te putem ajuta.', 'Сообщение попадёт к команде EX AI вместе с адресом твоего аккаунта и моделью телефона, чтобы мы могли помочь.', 'The message reaches the EX AI team together with your account address and phone model, so we can help.')}</p>
      </>}
    </div>
  </GlassOverlay>;
}
