import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }));
import { useAppOnline } from '@/lib/app-online';

beforeEach(() => {
  vi.useFakeTimers();
  mocks.rpc.mockReset().mockResolvedValue({ error: null });
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('app online leases', () => {
  it('does not announce signed-out visitors', async () => {
    renderHook(() => useAppOnline(null));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('announces visible players immediately and renews every 30 seconds', async () => {
    renderHook(() => useAppOnline('player'));
    await act(async () => {});
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith('touch_app_online', { _session: expect.any(String), _active: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
  });
  it('removes a hidden tab and restores it when visible without renewing while hidden', async () => {
    renderHook(() => useAppOnline('player'));
    await act(async () => {});
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(mocks.rpc).toHaveBeenLastCalledWith('touch_app_online', expect.objectContaining({ _active: false }));
    const calls = mocks.rpc.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(mocks.rpc).toHaveBeenCalledTimes(calls);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(mocks.rpc).toHaveBeenLastCalledWith('touch_app_online', expect.objectContaining({ _active: true }));
  });
  it('keeps each tab independent and removes its own lease on exit', async () => {
    const first = renderHook(() => useAppOnline('player'));
    renderHook(() => useAppOnline('player'));
    await act(async () => {});
    const sessionA = mocks.rpc.mock.calls[0]?.[1]._session;
    const sessionB = mocks.rpc.mock.calls[1]?.[1]._session;
    expect(sessionA).not.toEqual(sessionB);
    first.unmount();
    await act(async () => {});
    expect(mocks.rpc).toHaveBeenLastCalledWith('touch_app_online', { _session: sessionA, _active: false });
  });
});