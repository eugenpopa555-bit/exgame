import { createFileRoute } from '@tanstack/react-router';
import { telegramUpdate, telegramStartToken } from '@/lib/telegram-policy';

export const Route = createFileRoute('/api/public/telegram/webhook')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const key = process.env['TELEGRAM_API_KEY'];
    if (!key) return new Response('Unavailable', { status: 503 });
    const { createHash, timingSafeEqual } = await import('node:crypto');
    const expected = createHash('sha256').update(`telegram-webhook:${key}`).digest('base64url');
    const actual = request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '';
    if (actual.length !== expected.length || !timingSafeEqual(Buffer.from(actual), Buffer.from(expected))) return new Response('Unauthorized', { status: 401 });
    const text = await request.text();
    if (text.length > 16000) return new Response('Too large', { status: 413 });
    let json: unknown;
    try { json = JSON.parse(text); } catch { return new Response('Invalid update', { status: 400 }); }
    const update = telegramUpdate.safeParse(json);
    if (!update.success) return Response.json({ ok: true, ignored: true });
    const message = update.data.message;
    const token = telegramStartToken(message?.text);
    if (!message || !token || message.from.id !== message.chat.id) return Response.json({ ok: true, ignored: true });
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error } = await db.rpc('consume_telegram_link', { _hash: createHash('sha256').update(token).digest('hex'), _chat: message.chat.id });
    if (error) return Response.json({ error: 'Link unavailable' }, { status: 503 });
    return Response.json({ ok: true });
  } } },
});