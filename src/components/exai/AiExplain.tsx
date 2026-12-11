import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { explainAiTopic } from '@/lib/ex-ai.functions';
import { aiTopicName, type AiTopicId } from '@/lib/ex-ai-topics';
import logo from '@/assets/ex-ai-logo.webp.asset.json';

const ASK = 'exg:ask-ex-ai';
export const AI_HOLD_MS = 550;
const INTRO_MS = 1500;

/** Asks EX AI to explain something in the app; the host plays the intro and opens the chat. */
export function askExAi(topic: AiTopicId) {
  window.dispatchEvent(new CustomEvent<AiTopicId>(ASK, { detail: topic }));
}

/** Press-and-hold on a card or button. A normal tap, a scroll or a drag never triggers it. */
export function useAiHold() {
  const timer = useRef<number | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const fired = useRef(false);
  const clear = () => { if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; } };
  useEffect(() => clear, []);
  return (topic: AiTopicId) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
      clear(); fired.current = false; start.current = { x: event.clientX, y: event.clientY };
      timer.current = window.setTimeout(() => {
        timer.current = null; fired.current = true;
        try { navigator.vibrate?.(18); } catch { /* Vibration is optional. */ }
        askExAi(topic);
      }, AI_HOLD_MS);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => { if (Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 10) clear(); },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    // The tap that ends a hold must not also open the game.
    onClick: (event: MouseEvent<HTMLElement>) => { if (fired.current) { fired.current = false; event.preventDefault(); event.stopPropagation(); } },
    onContextMenu: (event: MouseEvent<HTMLElement>) => event.preventDefault(),
  });
}

/** Mounted once: the EX AI head pops in, the wordmark slides out to the right, then the explaining chat opens. */
export function AiExplainHost() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const go = useNavigate();
  const cache = useQueryClient();
  const explain = useServerFn(explainAiTopic);
  const [topic, setTopic] = useState<AiTopicId | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (!userId) return;
    const open = (event: Event) => {
      const id = (event as CustomEvent<AiTopicId>).detail;
      if (busy.current || !id) return;
      busy.current = true;
      setTopic(id);
      const wait = new Promise((done) => window.setTimeout(done, INTRO_MS));
      void (async () => {
        try {
          const [result] = await Promise.all([explain({ data: { topic: id, ru } }), wait]);
          if ('error' in result) {
            toast.error(result.error === 'limit' ? (ru ? 'Слишком много объяснений за сегодня. Попробуй завтра.' : 'Prea multe explicații azi. Încearcă mâine.') : (ru ? 'EX AI не смог открыть объяснение.' : 'EX AI nu a putut deschide explicația.'));
          } else {
            void cache.invalidateQueries({ queryKey: ['ai-threads', userId] });
            await go({ to: '/ai/$threadId', params: { threadId: result.threadId } });
          }
        } catch {
          toast.error(ru ? 'EX AI не смог открыть объяснение. Проверь интернет.' : 'EX AI nu a putut deschide explicația. Verifică internetul.');
        }
        window.setTimeout(() => { busy.current = false; setTopic(null); }, 250);
      })();
    };
    window.addEventListener(ASK, open);
    return () => window.removeEventListener(ASK, open);
  }, [userId, ru, explain, go, cache]);

  if (!topic || typeof document === 'undefined') return null;
  return createPortal(<div className="exai-intro" role="status" aria-live="polite">
    <div className="exai-intro-logo"><img src={logo.url} alt="EX AI" width={720} height={252} draggable={false} /></div>
    <p>{ru ? 'Объясняю' : 'Îți explic'}: <strong>{aiTopicName(topic, ru)}</strong></p>
  </div>, document.body);
}
