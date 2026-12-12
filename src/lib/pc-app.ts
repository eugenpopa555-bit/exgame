import { useEffect } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';

// The separate computer (BlueStacks) Android build. It is recognised only by its own
// native plugin, so phones and browsers can never be mistaken for it.
type PcScreenPlugin = { landscape(options: { on: boolean }): Promise<void> };
const PcScreen = registerPlugin<PcScreenPlugin>('PcScreen');

export function isPcApp(): boolean {
  try { return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('PcScreen'); } catch { return false; }
}

// Screens that are played sideways and show a "turn the phone" gate when upright.
const SIDEWAYS = ['/gaming/diamond-racing', '/gaming/dame', '/gaming/last-zone', '/gaming/combat-3d'];
const SIDEWAYS_ROOMS = ['/gaming/race-room/', '/kwroom/'];

export function playedSideways(pathname: string): boolean {
  return SIDEWAYS.includes(pathname) || SIDEWAYS_ROOMS.some(prefix => pathname.startsWith(prefix) && pathname.length > prefix.length);
}

/** Computer build only: lighter glass effects and a wide window just for sideways games. */
export function usePcApp(pathname: string) {
  const sideways = playedSideways(pathname);
  useEffect(() => {
    if (!isPcApp()) return;
    document.documentElement.setAttribute('data-pc-app', '');
  }, []);
  useEffect(() => {
    if (!isPcApp()) return;
    void PcScreen.landscape({ on: sideways }).catch(() => {});
  }, [sideways]);
}
