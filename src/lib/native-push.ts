import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { unregisterPhone } from './push.functions';
import { PHONE_ALERT_CHANNEL_OPTIONS, PHONE_CALL_CHANNEL, PHONE_CALL_SOUND } from './phone-delivery';

export const hasAndroidPush = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
let currentToken: string | null = null;
export function rememberPhoneToken(token: string) { currentToken = token; }
export async function preparePhoneAlerts() {
  if (hasAndroidPush()) {
    await PushNotifications.createChannel(PHONE_ALERT_CHANNEL_OPTIONS);
    await PushNotifications.createChannel({ ...PHONE_ALERT_CHANNEL_OPTIONS, id: PHONE_CALL_CHANNEL, name: 'EX GAMING Calls', sound: PHONE_CALL_SOUND });
  }
}
export async function disconnectPhone() {
  if (!hasAndroidPush()) return;
  if (currentToken) await unregisterPhone({ data: { token: currentToken } });
  await PushNotifications.unregister();
  currentToken = null;
}
export { PushNotifications };