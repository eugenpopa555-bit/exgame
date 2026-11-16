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
  voice_call_id?: string | null;
}, image?: string, destination?: string | null) {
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