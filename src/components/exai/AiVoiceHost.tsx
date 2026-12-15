import { lazy, Suspense, useEffect, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useVoiceChat } from '@/lib/ex-ai-voice-bridge';
import { useTranslateOpen } from '@/lib/ex-ai-translate-bridge';

const AiVoiceButton = lazy(() => import('./AiVoice').then((m) => ({ default: m.AiVoiceButton })));
const AiTranslateButton = lazy(() => import('./AiTranslate').then((m) => ({ default: m.AiTranslateButton })));

/**
 * Keeps the EX AI voice call above the pages: started from the EX AI screen, it goes on while the
 * player opens other parts of the app, and ends on Stop, Exit or sign-out.
 */
export function AiVoiceHost() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const onAi = useRouterState({ select: (state) => state.location.pathname === '/ai' || state.location.pathname.startsWith('/ai/') });
  const chat = useVoiceChat();
  const translating = useTranslateOpen();
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (onAi) setArmed(true); }, [onAi]);
  if (!userId || !armed) return null;
  return <Suspense fallback={null}><div className="exai-voice-host">
    <AiVoiceButton key={userId} ru={lang === 'ru'} launcher={onAi && chat !== null && chat.launcher} threadId={chat?.threadId ?? null} {...(chat ? { onSaved: chat.onSaved } : {})} />
    {(onAi || translating) && <AiTranslateButton key={userId} ru={lang === 'ru'} />}
  </div></Suspense>;
}
