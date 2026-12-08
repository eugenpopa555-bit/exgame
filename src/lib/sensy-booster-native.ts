import { Capacitor, registerPlugin } from '@capacitor/core';
import type { Booster } from './sensy-booster';

type Status = { permission: boolean; running: boolean; x?: number; y?: number; locked?: boolean };
type Plugin = {
  status(): Promise<Status>;
  requestPermission(): Promise<void>;
  show(options: Booster & { lang: string }): Promise<void>;
  update(options: Booster & { lang: string }): Promise<void>;
  hide(): Promise<void>;
};
const SensyBooster = registerPlugin<Plugin>('SensyBooster');

/** The over-other-apps button exists only in Android builds that ship the SensyBooster plugin. */
export const boosterNativeAvailable = () =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('SensyBooster');

export const boosterNative = SensyBooster;
