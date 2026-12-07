import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';
import { gameAnnouncementImage, gamingAlertImage, gamingAlertPath, promotedGame } from '@/lib/gaming-alerts';
import { announcementLink } from '@/lib/announcements';
import { telegramGreeting } from '@/lib/telegram-greetings';
import { greetingPhotoPath } from '@/lib/telegram-greeting-jobs';

const RUN_BUDGET_MS = 4000;

export const Route = createFileRoute('/api/public/jobs/telegram-alerts')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const denied = await authenticateCronRequest(request);
    if (denied) return denied;
    const key = process.env['TELEGRAM_API_KEY'];
    const appKey = process.env['LOVABLE_API_KEY'];
    if (!key || !appKey) return Response.json({ error: 'Sending unavailable' }, { status: 503 });
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error: expireError } = await db.rpc('expire_unanswered_calls');
    if (expireError) return Response.json({ error: 'Call expiry unavailable' }, { status: 503 });
    const { error: enqueueError } = await db.rpc('enqueue_scheduled_gaming_alerts');
    if (enqueueError) return Response.json({ error: 'Gaming reminders unavailable' }, { status: 503 });
    const { data, error } = await db.rpc('claim_telegram_alerts');
    if (error) return Response.json({ error: 'Queue unavailable' }, { status: 503 });
    let sent = 0;
    // Sequential sends avoid Telegram's per-bot bursts.
    const items = data ?? [];
    const runStarted = Date.now();
    for (const [index, item] of items.entries()) {
      // The scheduler stops waiting after a few seconds: hand unstarted items back instead of leaving them half-claimed.
      if (Date.now() - runStarted > RUN_BUDGET_MS) {
        const { error: releaseError } = await db.rpc('release_telegram_alerts', { _leases: items.slice(index).map((rest) => rest.lease_id) });
        if (releaseError) console.error('Telegram queue release failed');
        break;
      }
      let sendStarted = false;
      // Returning to the queue is only for outcomes known to be undelivered, so the send marker is cleared with it.
      const save = (status: string, seconds = 120) => db.from('telegram_deliveries').update({ status, available_at: new Date(Date.now() + seconds * 1000).toISOString(), ...(status === 'pending' ? { send_started_at: null } : {}) }).eq('id', item.id).eq('lease_id', item.lease_id);
      try {
        const { data: media, error: mediaError } = await db.from('telegram_deliveries').select('chat_source,chat_message_id,image_path,public_image_url,destination_path,link_label,link_url,notification_id,user_id,missed_call_id,event_key,withdrawal_id,status').eq('id', item.id).eq('lease_id', item.lease_id).single();
        if (mediaError || !media) throw new Error('Delivery authorization unavailable');
        if (media.status !== 'sending') continue;
        if (media.withdrawal_id) {
          const allowed = await db.rpc('withdrawal_telegram_allowed', { _withdrawal: media.withdrawal_id, _user: media.user_id, _chat: item.chat_id });
          if (allowed.error) throw new Error('Withdrawal delivery authorization unavailable');
          if (!allowed.data) { await save('skipped'); continue; }
        }
        const game = promotedGame(media.image_path, media.public_image_url);
        if (game) {
          let query = db.from('game_schedules').select('game').eq('visible', true);
          if (game !== 'any') query = query.eq('game', game);
          const allowed = await query.limit(1);
          if (allowed.error) throw new Error('Game visibility unavailable');
          if (!allowed.data?.length) { await save('skipped'); continue; }
        }
        const resetAlert = media.event_key.startsWith('password-reset:');
        if (resetAlert) {
          const allowed = await db.rpc('has_role', { _user_id: media.user_id, _role: 'superadmin' });
          if (allowed.error) throw new Error('Administrator authorization unavailable');
          if (!allowed.data) { await save('skipped'); continue; }
        }
        if (media.missed_call_id) {
          const allowed = await db.rpc('missed_call_delivery_allowed', { _call: media.missed_call_id, _user: media.user_id });
          if (allowed.error) throw new Error('Call delivery unavailable');
          if (!allowed.data) { await save('skipped'); continue; }
        }
        if (media.chat_source && media.chat_message_id) {
          const allowed = await db.rpc('chat_alert_allowed', { _source: media.chat_source, _message: media.chat_message_id, _user: media.user_id });
          if (allowed.error) throw new Error('Chat delivery unavailable');
          if (!allowed.data) { await db.from('telegram_deliveries').update({status:'skipped'}).eq('id',item.id).eq('lease_id',item.lease_id); continue; }
        }
        if (media?.destination_path?.startsWith('/stiri/') && media.notification_id) {
          const allowed = await db.rpc('social_delivery_allowed', { _notification: media.notification_id, _user: media.user_id });
          if (allowed.error) throw new Error('Social delivery unavailable');
          if (!allowed.data) { await save('skipped'); continue; }
        }
        const link = announcementLink(media?.link_label, media?.link_url);
        let photo = gamingAlertImage(media?.public_image_url);
        let repost = false;
        if (media.notification_id && media.destination_path?.startsWith('/stiri/postare/')) {
          const result = await db.rpc('social_repost_delivery_media', { _notification: media.notification_id, _user: media.user_id });
          if (result.error) throw new Error('Repost delivery unavailable');
          const post = result.data as { path?: string; mime?: string; preview?: string } | null;
          if (post) {
            repost = true;
            const path = post.preview ?? (post.mime?.startsWith('image/') ? post.path : undefined);
            if (path) {
              const signed = await db.storage.from('social-media').createSignedUrl(path, 300);
              if (signed.error || !signed.data?.signedUrl) throw new Error('Repost image unavailable');
              photo = signed.data.signedUrl;
            }
          } else {
            const notice = await db.from('notifications').select('type').eq('id', media.notification_id).single();
            if (notice.error) throw new Error('Repost authorization unavailable');
            if (notice.data.type === 'social_repost') { await save('skipped'); continue; }
          }
        }
        const raceResult = !!media?.image_path && /^https:\/\/exgame\.app\/api\/public\/race-result-image\/[0-9a-f-]{36}$/i.test(media.image_path);
        const prizeImage = !!media?.image_path && /^https:\/\/exgame\.app\/api\/public\/prize-image\/[0-9a-f-]{36}$/i.test(media.image_path);
        if (media?.image_path) {
          if (prizeImage) photo = media.image_path;
          else if (raceResult) {
            const resultId = media.image_path.split('/').pop();
            const { data: result, error: resultError } = await db.from('race_results').select('finish_image_path').eq('id', resultId ?? '').maybeSingle();
            if (resultError || !result?.finish_image_path) throw new Error('Finish photo not yet available');
            const { data: capture, error: captureError } = await db.storage.from('race-results').download(result.finish_image_path);
            if (captureError || !capture) throw new Error('Finish photo not yet available');
            photo = media.image_path;
          }
          else if (gameAnnouncementImage(media.image_path)) photo = gameAnnouncementImage(media.image_path);
          else {
            const { data: signed, error: signError } = await db.storage.from('site-media').createSignedUrl(media.image_path, 3600);
            if (signError || !signed?.signedUrl) throw new Error('Image unavailable');
            photo = signed.signedUrl;
          }
        }
        let text = item.lang === 'ru' ? item.body_ru : item.body_ro;
        if (media.notification_id && media.destination_path === '/gaming' && gamingAlertImage(media.public_image_url)) {
          const queued = await db.from('notifications').select('created_at').eq('id', media.notification_id).eq('user_id', media.user_id).single();
          if (queued.error || !queued.data) throw new Error('Greeting date unavailable');
          const greeting = telegramGreeting(media.public_image_url, text, item.lang, queued.data.created_at);
          if (greeting) {
            const generated = await db.from('telegram_greeting_images').select('status,image_path').eq('greeting_date', greeting.date).eq('kind', greeting.kind).maybeSingle();
            if (generated.error) throw new Error('Greeting image unavailable');
            if (generated.data?.status !== 'ready') {
              const control = await db.from('telegram_greeting_control').select('paused').eq('id', true).single();
              if (control.error) throw new Error('Greeting control unavailable');
              const expired = Date.now() - new Date(queued.data.created_at).getTime() > 3_600_000;
              // Preparing a shared photo is not a Telegram delivery attempt.
              const pending = await db.from('telegram_deliveries').update({ status: control.data.paused || expired || generated.data?.status === 'failed' ? 'skipped' : 'pending', attempts: Math.max(0, item.attempts - 1), available_at: new Date(Date.now() + 120_000).toISOString() }).eq('id', item.id).eq('lease_id', item.lease_id);
              if (pending.error) throw new Error('Greeting defer unavailable');
              continue;
            }
            const path = greetingPhotoPath(greeting.date, greeting.kind);
            if (generated.data.image_path !== path) throw new Error('Greeting image path invalid');
            const signed = await db.storage.from('site-media').createSignedUrl(path, 3600);
            if (signed.error || !signed.data?.signedUrl) throw new Error('Greeting signing unavailable');
            text = greeting.text; photo = signed.data.signedUrl;
          }
        }
        const begun = await db.from('telegram_deliveries').update({ send_started_at: new Date().toISOString() }).eq('id', item.id).eq('lease_id', item.lease_id).eq('status', 'sending').select('id');
        if (begun.error || !begun.data.length) throw new Error('Delivery lease unavailable');
        sendStarted = true;
        const response = await fetch(`https://connector-gateway.lovable.dev/telegram/${photo ? 'sendPhoto' : 'sendMessage'}`, {
          method: 'POST', signal: AbortSignal.timeout(8000),
          headers: { Authorization: `Bearer ${appKey}`, 'X-Connection-Api-Key': key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: item.chat_id, ...(photo ? { photo, caption: text } : { text }), ...(raceResult ? {} : { reply_markup: { inline_keyboard: [...(link ? [[{ text: link.label, url: link.url }]] : []), [{ text: repost ? (item.lang === 'ru' ? 'Открыть публикацию' : 'Deschide postarea') : resetAlert ? 'Admin' : 'EX GAMING', url: `https://exgame.app${resetAlert ? '/admin' : gamingAlertPath(media?.destination_path, item.war_id ? `/kw/${item.war_id}` : '/notificari')}` }]] } }) }),
        });
        const payload = await response.json() as { ok?: boolean; error_code?: number; description?: string; parameters?: { retry_after?: number } };
        if (response.ok && payload.ok) {
          const { error: saveError } = await save('sent');
          if (saveError) throw new Error('Delivery save unavailable');
          sent++;
        } else {
          const code = payload.error_code ?? response.status;
          console.error('Telegram delivery failed', code, payload.description ?? 'provider_error');
          if (code === 403) await db.from('telegram_links').delete().eq('chat_id', item.chat_id);
          await save((code === 429 || code >= 500) && item.attempts < 5 ? 'pending' : 'failed', Math.max(120, payload.parameters?.retry_after ?? 0));
        }
      } catch (error) {
        console.error('Telegram delivery preparation failed', error);
        // After the provider call began the outcome is unknown: never resend, a duplicate is worse than a miss.
        await save(!sendStarted && item.attempts < 5 ? 'pending' : 'failed');
      }
    }
    return Response.json({ sent }, { headers: { 'Cache-Control': 'no-store' } });
  } } },
});