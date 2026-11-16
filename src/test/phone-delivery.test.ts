import { describe, expect, it, vi } from 'vitest';
import { deliverPhoneBatch, phoneMessage, PHONE_ALERT_CHANNEL_OPTIONS, PHONE_ALERT_SOUND } from '../lib/phone-delivery';

describe('Android alert delivery', () => {
  it('enables vibration on the same high-importance channel used by FCM', () => {
    const payload = phoneMessage({ token: 'test-device', kind: 'kw', lang: 'ro' });
    expect(PHONE_ALERT_CHANNEL_OPTIONS.vibration).toBe(true);
    expect(PHONE_ALERT_CHANNEL_OPTIONS.importance).toBe(4);
    expect(payload.message.android.notification!.channel_id).toBe(PHONE_ALERT_CHANNEL_OPTIONS.id);
    expect(payload.message.android.notification!.default_vibrate_timings).toBe(true);
  });
  it('plays the supplied sound with vibration and high-priority delivery', () => {
    const payload = phoneMessage({ token: 'test-device', kind: 'clan_message', lang: 'ru' });
    expect(payload.message.android.priority).toBe('HIGH');
    expect(payload.message.android.notification!.notification_priority).toBe('PRIORITY_HIGH');
    expect(payload.message.android.notification!.sound).toBe('exgame_notification.wav');
    expect(PHONE_ALERT_CHANNEL_OPTIONS.sound).toBe(PHONE_ALERT_SOUND);
    expect(payload.message.android.notification!.default_vibrate_timings).toBe(true);
    expect(payload.message.android.notification).not.toHaveProperty('default_sound');
    expect(payload.message.data.path).toBe('/mesaje');
  });
  it('retains global photos', () => {
    const payload = phoneMessage({ token: 'test-device', kind: 'global', lang: 'ro', body_ro: 'Test' }, 'https://example.com/photo.jpg');
    expect(payload.message.notification!.image).toBe('https://example.com/photo.jpg');
    expect(payload.message.android.notification!.image).toBe('https://example.com/photo.jpg');
  });
  it('incoming call alerts expire quickly and open the correct conversation without answering', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const payload = phoneMessage({ token: 'test-device', kind: 'global', lang: 'ro', voice_call_id: id }, undefined, `/mesaje?dm=${id}`);
    expect(payload.message.android.ttl).toBe('30s');
    expect(payload.message.android.notification!.channel_id).toBe('exgame_calls_v1');
    expect(payload.message.android.notification!.sound).toBe('exgame_call.mp3');
    expect(payload.message.data.path).toBe(`/mesaje?dm=${id}`);
    expect(payload.message.data).not.toHaveProperty('accept');
  });
  it('sends other recipients without waiting for one slow device, at most ten at once', async () => {
    let active = 0;
    let peak = 0;
    const completed: number[] = [];
    let release: (() => void) | undefined;
    const slow = new Promise<void>(resolve => { release = resolve; });
    const work = deliverPhoneBatch(Array.from({ length: 25 }, (_, i) => i), async i => {
      active++;
      peak = Math.max(peak, active);
      if (i === 0) await slow;
      else await Promise.resolve();
      completed.push(i);
      active--;
    });
    await vi.waitFor(() => expect(completed).toHaveLength(24));
    expect(peak).toBe(10);
    release?.();
    await work;
    expect(new Set(completed).size).toBe(25);
  });
  it('does not send when the authorized queue is empty', async () => {
    const send = vi.fn();
    await deliverPhoneBatch([], send);
    expect(send).not.toHaveBeenCalled();
  });
});
describe('native call push', () => {
  it('sends ringing calls as data-only so the phone shows its own call screen', async () => {
    const { phoneMessage } = await import('@/lib/phone-delivery');
    const m = phoneMessage({ token: 't', kind: 'call' as never, lang: 'ro', voice_call_id: '00000000-0000-0000-0000-000000000001', user_id: 'u' }, undefined, null, { kind: 'video', nickname: 'Ana', sig: 's' });
    expect('notification' in m.message).toBe(false);
    expect(m.message.data).toMatchObject({ type: 'call', kind: 'video', nickname: 'Ana', sig: 's' });
    expect(m.message.android.priority).toBe('HIGH');
  });
  it('signs decline requests per call and recipient', async () => {
    process.env['AGORA_APP_CERTIFICATE'] = 'a'.repeat(32);
    const { callSignature } = await import('@/lib/phone-delivery');
    const a = await callSignature('c1', 'u1');
    expect(a).toMatch(/^[a-f\d]{64}$/);
    expect(await callSignature('c1', 'u2')).not.toBe(a);
  });
});
