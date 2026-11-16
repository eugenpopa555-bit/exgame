import { pushCopy, pushPath, type PushKind } from './push-policy';
import { gamingAlertPath } from './gaming-alerts';

// A new channel avoids inheriting the old fallback channel's silent defaults.
export const PHONE_ALERT_CHANNEL = 'exgame_alerts_v3';
export const PHONE_ALERT_SOUND = 'exgame_notification.wav';
export const PHONE_CALL_CHANNEL = 'exgame_calls_v1';
export const PHONE_CALL_SOUND = 'exgame_call.mp3';
export const PHONE_ALERT_CHANNEL_OPTIONS = {
  id: PHONE_ALERT_CHANNEL,
  name: 'EX GAMING',
  sound: PHONE_ALERT_SOUND,
  importance: 4 as const,
  visibility: 0 as const,
  vibration: true,
  lights: true,
};

export function phoneMessage(item: {
  token: string; kind: PushKind; lang: string;
  body_ro?: string | null; body_ru?: string | null; war_id?: string | null;
  voice_call_id?: string | null; user_id?: string;
}, image?: string, destination?: string | null, call?: { kind: string; nickname: string; sig: string }) {
  // Data-only call messages let the native app show a lock-screen call screen itself.
  if (item.voice_call_id && call) {
    const copy = pushCopy(item.kind, item.lang, item.body_ro, item.body_ru);
    return { message: { token: item.token, android: { priority: 'HIGH', ttl: '30s' }, data: {
      type: 'call', call_id: item.voice_call_id, user_id: item.user_id ?? '', kind: call.kind, nickname: call.nickname,
      title: copy.title ?? 'EX GAMING', body: copy.body ?? '', sig: call.sig, lang: item.lang,
      path: gamingAlertPath(destination, pushPath(item.kind, item.war_id)),
    } } };
  }
  return {
    message: {
      token: item.token,
      notification: { ...pushCopy(item.kind, item.lang, item.body_ro, item.body_ru), ...(image ? { image } : {}) },
      data: { path: gamingAlertPath(destination, pushPath(item.kind, item.war_id)) },
      android: {
        priority: 'HIGH',
        ttl: item.voice_call_id ? '30s' : '3600s',
        notification: {
          channel_id: item.voice_call_id ? PHONE_CALL_CHANNEL : PHONE_ALERT_CHANNEL,
          notification_priority: 'PRIORITY_HIGH',
          sound: item.voice_call_id ? PHONE_CALL_SOUND : PHONE_ALERT_SOUND,
          default_vibrate_timings: true,
          ...(image ? { image } : {}),
        },
      },
    },
  };
}

export async function deliverPhoneBatch<T>(items: readonly T[], deliver: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(10, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      if (item !== undefined) await deliver(item);
    }
  }));
}
// Server-only: lets the phone decline a ringing call without a signed-in web session.
export async function callSignature(call: string, user: string) {
  const secret = process.env['AGORA_APP_CERTIFICATE'];
  if (!secret) throw new Error('Call signing unavailable');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(`exg-call-decline:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${call}:${user}`));
  return Array.from(new Uint8Array(mac), b => b.toString(16).padStart(2, '0')).join('');
}
