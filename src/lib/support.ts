import { z } from 'zod';

export const SUPPORT_CODE_SECONDS = 60;
export const SUPPORT_MAX_AI_REPLIES = 30;
export const SUPPORT_MAX_IMAGES = 10;
export const SUPPORT_STORE = 'exg-support-ticket';

export const supportOpen = z.object({ uid: z.string().regex(/^\d{5,20}$/), lang: z.enum(['ro', 'ru']) });
export const supportKey = z.object({ ticketId: z.uuid(), secret: z.string().regex(/^[a-f0-9]{48}$/) });
export const supportText = supportKey.extend({ body: z.string().trim().min(1).max(1000) });
export const supportImage = supportKey.extend({ image: z.string().max(950_000).startsWith('data:image/jpeg;base64,') });
export const supportRecovery = supportKey.extend({ code: z.string().max(10), password: z.string().max(72) });
export const supportAdminId = z.object({ id: z.uuid() });
export const supportAdminText = supportAdminId.extend({ body: z.string().trim().min(1).max(1000) });

export type SupportStatus = 'ai' | 'waiting' | 'human' | 'closed';
export type SupportMessage = {
  id: string;
  sender: 'user' | 'ai' | 'admin' | 'system';
  kind: 'text' | 'image' | 'code' | 'event';
  body: string;
  imageUrl: string | null;
  createdAt: string;
};

/** Whole seconds a recovery code may still be used; 0 once the minute has passed. */
export function supportCodeSeconds(expiresAt: string | null | undefined, now = Date.now()) {
  if (!expiresAt) return 0;
  const left = Math.ceil((Date.parse(expiresAt) - now) / 1000);
  return Number.isFinite(left) ? Math.min(SUPPORT_CODE_SECONDS, Math.max(0, left)) : 0;
}

const EVENTS: Record<string, { ro: string; ru: string }> = {
  human_requested: { ro: 'Ai cerut suport uman. Un administrator se va conecta în curând — rămâi pe pagină.', ru: 'Вы запросили оператора. Администратор скоро подключится — не закрывайте страницу.' },
  human_joined: { ro: '🟢 S-a conectat un suport real.', ru: '🟢 Подключился живой оператор.' },
  closed: { ro: 'Conversația a fost închisă.', ru: 'Чат закрыт.' },
  recovered: { ro: '✅ Contul a fost recuperat cu parola nouă.', ru: '✅ Аккаунт восстановлен с новым паролем.' },
  ai_limit: { ro: 'Asistentul nu mai poate răspunde aici. Apasă „Cere suport uman”.', ru: 'Ассистент больше не может отвечать. Нажмите «Позвать оператора».' },
  ai_unavailable: { ro: 'Asistentul nu a putut răspunde acum. Încearcă din nou sau apasă „Cere suport uman”.', ru: 'Ассистент сейчас не смог ответить. Повторите или нажмите «Позвать оператора».' },
};

export function supportEventText(key: string, ru: boolean) {
  const entry = EVENTS[key];
  return entry ? (ru ? entry.ru : entry.ro) : '';
}

export function supportGreeting(ru: boolean) {
  return ru
    ? 'Привет! Я ассистент EX GAMING. Расскажите, что случилось — помогу восстановить пароль или вход. Если не получится, нажмите «Позвать оператора».'
    : 'Salut! Sunt asistentul EX GAMING. Spune-mi ce s-a întâmplat — te ajut să-ți recuperezi parola sau intrarea în cont. Dacă nu reușim, apasă „Cere suport uman”.';
}
