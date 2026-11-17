import { hasNativeCalls, NativeCalls } from './native-calls';

export type CaptureKind = 'microphone' | 'camera';
export type CaptureState = PermissionState | 'unknown' | 'unavailable';
export type CapturePermissions = Record<CaptureKind, CaptureState>;

export async function readCallPermissions(): Promise<CapturePermissions> {
  if (hasNativeCalls()) {
    try { return await NativeCalls.checkCapturePermissions(); } catch { /* Older APK: use its web capture permissions. */ }
  }
  const read = async (name: CaptureKind): Promise<CaptureState> => {
    if (!navigator.mediaDevices?.getUserMedia) return 'unavailable';
    try { return (await navigator.permissions.query({ name: name as PermissionName })).state; }
    catch { return 'unknown'; }
  };
  const [microphone, camera] = await Promise.all([read('microphone'), read('camera')]);
  return { microphone, camera };
}

// Test capture must never leave a microphone/camera running after granting access.
export async function requestBrowserCapture(kind: CaptureKind): Promise<void> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: kind === 'microphone', video: kind === 'camera' });
  stream.getTracks().forEach(track => track.stop());
}

export async function requestCallPermission(kind: CaptureKind): Promise<CaptureState> {
  if (hasNativeCalls()) {
    try { return (await NativeCalls.requestCapturePermissions({ kind }))[kind]; }
    catch (error) {
      // Fall back only when the installed APK predates this bridge method.
      if (!/not implemented|unimplemented|not available/i.test(String(error))) throw error;
    }
  }
  await requestBrowserCapture(kind);
  const actual = await readCallPermissions();
  return actual[kind] === 'unknown' ? 'granted' : actual[kind];
}