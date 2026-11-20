import { createServerFn } from '@tanstack/react-start';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { recoveryIdentity } from './password-recovery';

const hash = (s: string) => createHash('sha256').update(s).digest('hex');

export const requestTelegramReset = createServerFn({ method: 'POST' })
  .validator((input: unknown) => recoveryIdentity.parse(input))
  .handler(async ({ data }) => {
    const key = process.env['TELEGRAM_API_KEY'];
    const appKey = process.env['LOVABLE_API_KEY'];
    if (!key || !appKey) return { ok: false as const, error: 'unavailable' };
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const secret = randomBytes(24).toString('hex');
    const code = String(randomInt(100000, 1000000));
    const result = await db.rpc('create_telegram_reset', { _uid: data.uid, _secret: hash(secret), _code: hash(code) });
    if (result.error) throw new Error('Recovery unavailable');
    const row = result.data as { id: string; chat: number; lang: string; expiresAt: string } | null;
    // Do not reveal whether an ID exists, is linked or has just requested a code.
    if (!row) return { ok: true as const, requestId: crypto.randomUUID(), secret, expiresAt: new Date(Date.now() + 60000).toISOString() };
    try {
      const response = await fetch('https://connector-gateway.lovable.dev/telegram/sendMessage', {
        method: 'POST', signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Bearer ${appKey}`, 'X-Connection-Api-Key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: row.chat, text: row.lang === 'ru'
          ? `EX GAMING: код восстановления ${code}. Действует 60 секунд с момента запроса. Никому не сообщайте код. Если вы не запрашивали его, проигнорируйте сообщение.`
          : `EX GAMING: cod de recuperare ${code}. Valabil 60 de secunde de la cerere. Nu transmite codul nimănui. Dacă nu l-ai cerut tu, ignoră mesajul.` }),
      });
      const body = await response.text();
      if (!response.ok) { console.error('Telegram recovery delivery failed', response.status); throw new Error('Delivery failed'); }
      const payload = JSON.parse(body) as { ok?: boolean; description?: string };
      if (!payload.ok) { console.error('Telegram recovery delivery failed', response.status, payload.description); throw new Error('Delivery failed'); }
      const updated = await db.from('password_reset_requests').update({ status: 'approved', approved_at: new Date().toISOString() }).eq('id', row.id).eq('status', 'pending');
      if (updated.error) throw new Error('Recovery unavailable');
      return { ok: true as const, requestId: row.id, secret, expiresAt: row.expiresAt };
    } catch {
      // Never automatically retry an ambiguous Telegram send or extend its deadline.
      await db.from('password_reset_requests').update({ status: 'rejected', code_hash: null }).eq('id', row.id).eq('status', 'pending');
      return { ok: false as const, error: 'delivery_failed' };
    }
  });
