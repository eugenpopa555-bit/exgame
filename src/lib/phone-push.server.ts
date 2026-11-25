import type { PushKind } from './push-policy';
import { deliverPhoneBatch, phoneMessage, callSignature } from './phone-delivery';
import { gameAnnouncementImage, gamingAlertImage, promotedGame } from './gaming-alerts';

// Shared by the minute job and by call start, so ringing phones are reached immediately.
export async function runPhonePush(): Promise<Response | { sent: number }> {
    const apiKey = process.env['LOVABLE_API_KEY'];
    const connectionKey = process.env['FIREBASE_MESSAGING_API_KEY'];
    if (!apiKey || !connectionKey) return Response.json({ error: 'Sending not configured' }, { status: 503 });
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: deliveries, error } = await db.rpc('claim_phone_push', { _limit: 50 });
    if (error) return Response.json({ error: 'Queue unavailable' }, { status: 503 });
    let sent = 0;
    // Slow devices no longer block every later recipient; leases remain caller-checked.
    await deliverPhoneBatch(deliveries ?? [], async item => {
      try {
        const kind = item.kind as PushKind;
        let call: { kind: string; nickname: string; sig: string } | undefined;
        const { data: media, error: mediaError } = await db.from('push_deliveries').select('voice_call_id,chat_source,chat_message_id,image_path,public_image_url,destination_path,social_notification_id,user_id').eq('id', item.id).eq('lease_id', item.lease_id).single();
        if (mediaError || !media) throw new Error('Delivery authorization unavailable');
        const game = promotedGame(media.image_path, media.public_image_url);
        if (game) {
          let query = db.from('game_schedules').select('game').eq('visible', true);
          if (game !== 'any') query = query.eq('game', game);
          const allowed = await query.limit(1);
          if (allowed.error) throw new Error('Game visibility unavailable');
          if (!allowed.data?.length) { await db.from('push_deliveries').update({ status: 'skipped' }).eq('id', item.id).eq('lease_id', item.lease_id); return; }
        }
        if (media.voice_call_id) {
          const allowed = await db.rpc('voice_delivery_allowed', { _call: media.voice_call_id, _user: media.user_id });
          if (allowed.error) throw new Error('Call delivery unavailable');
          if (!allowed.data) { await db.from('push_deliveries').update({status:'skipped'}).eq('id',item.id).eq('lease_id',item.lease_id); return; }
          const { data: vc, error: callError } = await db.from('voice_calls').select('media_kind,caller_id').eq('id', media.voice_call_id).single();
          if (callError || !vc) throw new Error('Call details unavailable');
          const { data: caller, error: callerError } = await db.from('profiles').select('ff_nickname').eq('id', vc.caller_id).single();
          if (callerError || !caller) throw new Error('Caller details unavailable');
          call = { kind: vc?.media_kind === 'video' ? 'video' : 'audio', nickname: caller?.ff_nickname ?? 'EX', sig: await callSignature(media.voice_call_id, media.user_id) };
        }
        if (media.chat_source && media.chat_message_id) {
          const allowed = await db.rpc('chat_alert_allowed', { _source: media.chat_source, _message: media.chat_message_id, _user: media.user_id });
          if (allowed.error) throw new Error('Chat delivery unavailable');
          if (!allowed.data) { await db.from('push_deliveries').update({status:'skipped'}).eq('id',item.id).eq('lease_id',item.lease_id); return; }
        }
        if (media?.social_notification_id) {
          const allowed = await db.rpc('social_delivery_allowed', { _notification: media.social_notification_id, _user: media.user_id });
          if (allowed.error) throw new Error('Social delivery unavailable');
          if (!allowed.data) { await db.from('push_deliveries').update({status:'skipped'}).eq('id',item.id).eq('lease_id',item.lease_id); return; }
        }
        let image = gamingAlertImage(media?.public_image_url);
        if (kind === 'global' && gameAnnouncementImage(media?.image_path)) image = gameAnnouncementImage(media?.image_path);
        else if (kind === 'global' && media?.image_path) {
          const { data: signed, error: signError } = await db.storage.from('site-media').createSignedUrl(media.image_path, 3600);
          if (signError || !signed?.signedUrl) throw new Error('Image unavailable');
          image = signed.signedUrl;
        }
        const response = await fetch('https://connector-gateway.lovable.dev/firebase_messaging/v1/projects/_/messages:send', {
          method: 'POST', signal: AbortSignal.timeout(8000),
          headers: { Authorization: `Bearer ${apiKey}`, 'X-Connection-Api-Key': connectionKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(phoneMessage({ ...item, kind, voice_call_id: media.voice_call_id, user_id: media.user_id }, image, media?.destination_path, call)),
        });
        if (response.ok) {
          const { error: saveError } = await db.from('push_deliveries').update({ status: 'sent' }).eq('id', item.id).eq('lease_id', item.lease_id);
          if (saveError) throw new Error('Delivery state unavailable');
          sent++;
          return;
        }
        const body = await response.text();
        // Provider responses may contain device tokens; log only a safe classification.
        const stale = body.includes('UNREGISTERED');
        console.error('Firebase push failed', response.status, stale ? 'UNREGISTERED' : 'provider_error');
        if (stale) {
          await db.from('push_deliveries').update({ status: 'failed' }).eq('id', item.id).eq('lease_id', item.lease_id);
          const { error: cleanupError } = await db.from('push_devices').delete().eq('token', item.token);
          if (cleanupError) console.error('Firebase stale device cleanup failed');
          return;
        }
        const retry = response.status === 429 || response.status >= 500;
        await db.from('push_deliveries').update({ status: retry && item.attempts < 5 ? 'pending' : 'failed', available_at: new Date(Date.now() + Math.min(3600, 30 * 2 ** item.attempts) * 1000).toISOString() }).eq('id', item.id).eq('lease_id', item.lease_id);
      } catch {
        await db.from('push_deliveries').update({ status: item.attempts < 5 ? 'pending' : 'failed', available_at: new Date(Date.now() + 120000).toISOString() }).eq('id', item.id).eq('lease_id', item.lease_id);
      }
    });
    return { sent };
}
