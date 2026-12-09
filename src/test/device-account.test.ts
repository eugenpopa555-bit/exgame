import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  getKey: vi.fn(),
  signIn: vi.fn(),
  native: true,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: mocks.rpc, auth: { signInWithPassword: mocks.signIn } },
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mocks.native,
    getPlatform: () => 'android',
    isPluginAvailable: () => true,
  },
  registerPlugin: () => ({ getKey: mocks.getKey }),
}));

import { forgetUid, rememberUid, restoreSavedUid, signInWithId } from '@/lib/device-account';

const deviceKey = 'a'.repeat(64);

describe('Free Fire ID remembered after Android reinstall', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mocks.native = true;
    mocks.getKey.mockResolvedValue({ key: deviceKey });
  });

  it('fills the confirmed ID when reinstalling cleared local storage', async () => {
    mocks.rpc.mockResolvedValue({ data: '2980299428', error: null });
    expect(await restoreSavedUid()).toBe('2980299428');
    expect(mocks.rpc).toHaveBeenCalledWith('read_device_login_hint', { _device_key: deviceKey });
    expect(localStorage.getItem('exg-last-uid')).toBe('2980299428');
  });

  it('does not query a device hint in an ordinary browser', async () => {
    mocks.native = false;
    expect(await restoreSavedUid()).toBeNull();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('saves only the authenticated profile ID against the one-way device key', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    await rememberUid('330643008');
    expect(localStorage.getItem('exg-last-uid')).toBe('330643008');
    expect(mocks.rpc).toHaveBeenCalledWith('remember_device_login', { _device_key: deviceKey });
  });

  it('clears both suggestions when the player chooses another ID', async () => {
    localStorage.setItem('exg-last-uid', '330643008');
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    await forgetUid();
    expect(localStorage.getItem('exg-last-uid')).toBeNull();
    expect(mocks.rpc).toHaveBeenCalledWith('forget_device_login_hint', { _device_key: deviceKey });
  });

  it('never stores the password with the remembered ID', async () => {
    mocks.signIn.mockResolvedValue({ error: null });
    expect(await signInWithId('330643008', 'private-password')).toBe(true);
    expect(localStorage.getItem('exg-last-uid')).toBe('330643008');
    expect(localStorage.getItem('exg-last-uid')).not.toContain('private-password');
    expect(mocks.signIn).toHaveBeenCalledWith({ email: 'ff330643008@players.exgaming.app', password: 'private-password' });
  });
});
