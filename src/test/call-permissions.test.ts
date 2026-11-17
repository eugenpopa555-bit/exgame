import { afterEach, describe, expect, it, vi } from 'vitest';
import { readCallPermissions, requestCallPermission } from '@/lib/call-permissions';

vi.mock('@/lib/native-calls', () => ({ hasNativeCalls: () => false, NativeCalls: {} }));
afterEach(() => vi.restoreAllMocks());

describe('call capture permissions', () => {
  it('shows actual grants and denials rather than a saved preference', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn() } });
    Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: vi.fn(async ({ name }) => ({ state: name === 'microphone' ? 'granted' : 'denied' })) } });
    expect(await readCallPermissions()).toEqual({ microphone: 'granted', camera: 'denied' });
  });
  it('requests only the selected camera and stops all acquired tracks immediately', async () => {
    const stop = vi.fn();
    const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }, { stop }] }));
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: vi.fn(async () => ({ state: 'granted' })) } });
    expect(await requestCallPermission('camera')).toBe('granted');
    expect(getUserMedia).toHaveBeenCalledWith({ audio: false, video: true });
    expect(stop).toHaveBeenCalledTimes(2);
  });
  it('does not pretend a refused microphone is permitted', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(async () => { throw new DOMException('Blocked', 'NotAllowedError'); }) } });
    await expect(requestCallPermission('microphone')).rejects.toThrow('Blocked');
  });
});