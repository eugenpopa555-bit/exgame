import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type NativeCallAction = { action: 'accept' | 'decline'; callId: string };
type NativeCallsPlugin = {
  checkCapturePermissions(): Promise<{ microphone: PermissionState; camera: PermissionState }>;
  requestCapturePermissions(options: { kind: 'microphone' | 'camera' }): Promise<{ microphone: PermissionState; camera: PermissionState }>;
  openPermissionSettings(): Promise<void>;
  available(): Promise<{ value: boolean }>;
  getPending(): Promise<Partial<NativeCallAction>>;
  join(options: { appId: string; channel: string; token: string; uid: number; video: boolean; nickname: string; lang: string }): Promise<void>;
  renewToken(options: { token: string }): Promise<void>;
  leave(): Promise<void>;
  dismiss(options: { callId?: string }): Promise<void>;
  addListener(event: 'callAction', cb: (e: NativeCallAction) => void): Promise<PluginListenerHandle>;
  addListener(event: 'connected' | 'ended' | 'tokenWillExpire', cb: () => void): Promise<PluginListenerHandle>;
};
export const NativeCalls = registerPlugin<NativeCallsPlugin>('NativeCalls');
// True only inside the new Android app that ships the Kotlin call engine.
export const hasNativeCalls = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('NativeCalls');
