import { z } from 'zod';

export const announcementInput = z.object({
  ro: z.string().trim().max(500),
  ru: z.string().trim().max(500),
}).refine(value => Boolean(value.ro || value.ru));

export function announcementBody(message: { body_ro: string | null; body_ru: string | null }, lang: string) {
  return lang === 'ru' ? message.body_ru || message.body_ro || '' : message.body_ro || message.body_ru || '';
}