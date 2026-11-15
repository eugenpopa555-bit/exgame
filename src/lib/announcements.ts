import { z } from 'zod';

export function normalizeAnnouncementUrl(value: string) {
  const url = value.trim();
  if (!url || /^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith('//')) return url;
  return `https://${url}`;
}

export function announcementLink(label?: string | null, url?: string | null) {
  if (!label?.trim() || !url?.trim() || label.trim().length > 60 || url.length > 2048) return null;
  try {
    const target = new URL(normalizeAnnouncementUrl(url));
    if (target.protocol !== 'https:' || target.username || target.password || !target.hostname.includes('.') || target.hostname === 'localhost' || target.hostname.endsWith('.local') || /^[\d.]+$/.test(target.hostname) || target.hostname.includes(':')) return null;
    return { label: label.trim(), url: target.href };
  } catch { return null; }
}

export const announcementInput = z.object({
  ro: z.string().trim().max(500),
  ru: z.string().trim().max(500),
  imagePath: z.string().regex(/^announcements\/[0-9a-f-]{36}\.webp$/).nullable().optional(),
  linkLabel: z.string().trim().max(60).optional(),
  linkUrl: z.string().trim().transform(normalizeAnnouncementUrl).pipe(z.string().max(2048)).optional(),
}).refine(value => Boolean(value.ro || value.ru))
  .refine(value => (!value.linkLabel && !value.linkUrl) || Boolean(announcementLink(value.linkLabel, value.linkUrl)), { path: ['linkUrl'], message: 'Invalid HTTPS link' });

export function announcementBody(message: { body_ro: string | null; body_ru: string | null }, lang: string) {
  return lang === 'ru' ? message.body_ru || message.body_ro || '' : message.body_ro || message.body_ru || '';
}