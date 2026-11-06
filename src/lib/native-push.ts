import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { unregisterPhone } from './push.functions';

export const hasAndroidPush = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
let currentToken: string | null = null;
export function rememberPhoneToken(token: string) { currentToken = token; }
export async function disconnectPhone() {
  if (!hasAndroidPush()) return;
  if (currentToken) await unregisterPhone({ data: { token: currentToken } });
  await PushNotifications.unregister();
  currentToken = null;
}
export { PushNotifications };