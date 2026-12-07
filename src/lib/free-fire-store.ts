export const FREE_FIRE_PLAY_STORE = 'https://play.google.com/store/apps/details?id=com.dts.freefireth';
export const FREE_FIRE_APP_STORE = 'https://apps.apple.com/app/id1300146617';
export const FREE_FIRE_SITE = 'https://ff.garena.com/';

/** Official Free Fire destination for the visitor's device: App Store on Apple phones/tablets, Google Play on Android, Garena's site elsewhere. */
export function freeFireStoreUrl(userAgent: string, maxTouchPoints = 0): string {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return FREE_FIRE_APP_STORE;
  // iPadOS reports itself as a Mac with a touch screen.
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return FREE_FIRE_APP_STORE;
  if (/Android/i.test(userAgent)) return FREE_FIRE_PLAY_STORE;
  return FREE_FIRE_SITE;
}
