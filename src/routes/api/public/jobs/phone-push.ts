import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';
import { pushCopy, pushPath } from '@/lib/push-policy';

export const Route = createFileRoute('/api/public/jobs/phone-push')({
  server: { handlers: { POST: async ({ request }) => {
    const denied = await authenticateCronRequest(request);
    if (denied) return denied;
    const apiKey = process.env['LOVABLE_API_KEY'];
    const connectionKey = process.env['FIREBASE_MESSAGING_API_KEY'];
    if (!apiKey || !connectionKey) return Response.json({ error: 'Sending not configured' }, { status: 503 });
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: deliveries, error } = await db.rpc('claim_phone_push', { _limit: 50 });
    if (error) return Response.json({ error: 'Queue unavailable' }, { status: 503 });
    let sent = 0;
    // Bound outbound concurrency, including media signing and delivery state writes.
    for (const item of deliveries ?? []) {
      try {
        const kind = item.kind as 'kw' | 'clan_message' | 'kw_message' | 'global';
        const { data: media } = await db.from('push_deliveries').select('image_path').eq('id', item.id).eq('lease_id', item.lease_id).single();
        let image: string | undefined;
        if (kind === 'global' && media?.image_path) {
          const { data: signed, error: signError } = await db.storage.from('site-media').createSignedUrl(media.image_path, 3600);
          if (signError || !signed?.signedUrl) throw new Error('Image unavailable');
          image = signed.signedUrl;
        }
        const response = await fetch('https://connector-gateway.lovable.dev/firebase_messaging/v1/projects/_/messages:send', {
          method: 'POST', signal: AbortSignal.timeout(8000),
          headers: { Authorization: `Bearer ${apiKey}`, 'X-Connection-Api-Key': connectionKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: { token: item.token, notification: { ...pushCopy(kind, item.lang, item.body_ro, item.body_ru), ...(image ? { image } : {}) }, data: { path: pushPath(kind, item.war_id) }, android: { priority: 'HIGH', ttl: '3600s', notification: { sound: 'default', ...(image ? { image } : {}) } } } }),
        });
        if (response.ok) {
          const { error: saveError } = await db.from('push_deliveries').update({ status: 'sent' }).eq('id', item.id).eq('lease_id', item.lease_id);
          if (saveError) throw new Error('Delivery state unavailable');
          sent++;
          continue;
        }
        const body = await response.text();
        // Provider responses may contain device tokens; log only a safe classification.
        const stale = body.includes('UNREGISTERED');
        console.error('Firebase push failed', response.status, stale ? 'UNREGISTERED' : 'provider_error');
        if (stale) {
          await db.from('push_deliveries').update({ status: 'failed' }).eq('id', item.id).eq('lease_id', item.lease_id);
          const { error: cleanupError } = await db.from('push_devices').delete().eq('token', item.token);
          if (cleanupError) console.error('Firebase stale device cleanup failed');
          continue;
        }
        const retry = response.status === 429 || response.status >= 500;
        await db.from('push_deliveries').update({ status: retry && item.attempts < 5 ? 'pending' : 'failed', available_at: new Date(Date.now() + Math.min(3600, 30 * 2 ** item.attempts) * 1000).toISOString() }).eq('id', item.id).eq('lease_id', item.lease_id);
      } catch {
        await db.from('push_deliveries').update({ status: item.attempts < 5 ? 'pending' : 'failed', available_at: new Date(Date.now() + 120000).toISOString() }).eq('id', item.id).eq('lease_id', item.lease_id);
      }
    }
    return Response.json({ sent }, { headers: { 'Cache-Control': 'no-store' } });
  } } },
});