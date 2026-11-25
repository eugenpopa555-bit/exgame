import { QueryClient } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ failure: false, calls: 0 }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ userId: 'caller', membership: { status: 'active', clan_id: 'clan', last_read_at: '2026-11-25T00:00:00Z' } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: () => {
    const q = { select: () => q, update: () => q, eq: () => q, in: () => q, gt: () => q, neq: () => q, order: () => q, limit: () => q,
      then: (resolve: (value: { data: unknown[] | null; count: number | null; error: Error | null }) => unknown) => { mocks.calls++; return Promise.resolve({ data: mocks.failure ? null : [], count: mocks.failure ? null : 3, error: mocks.failure ? new Error('temporary read failure') : null }).then(resolve); } };
    return q;
  }, channel: () => ({ on: () => ({ subscribe: () => ({}) }) }), removeChannel: vi.fn(),
} }));
import { readNotifications, markNotificationsRead } from '@/lib/notifications';
import { readClanUnread, useUnread } from '@/lib/unread';
afterEach(() => { cleanup(); mocks.failure = false; mocks.calls = 0; });
it('a failed inbox read does not return an empty successful inbox', async () => {
  mocks.failure = true;
  await expect(readNotifications('caller')).rejects.toThrow('temporary read failure');
});
it('a failed read receipt never clears confirmed unread notifications', async () => {
  mocks.failure = true;
  const client = new QueryClient(); const rows = [{ id: 'notification', read: false }];
  client.setQueryData(['notifications', 'caller'], rows);
  expect(await markNotificationsRead(client, 'caller')).toBe(false);
  expect(client.getQueryData(['notifications', 'caller'])).toEqual(rows);
});
it('a failed unread query never produces a confirmed zero', async () => {
  mocks.failure = true;
  await expect(readClanUnread('clan', '2026-11-25T00:00:00Z', 'caller')).rejects.toThrow('temporary read failure');
});
it('opening chat does not erase the confirmed count when the subsequent unread read fails', async () => {
  const { result, rerender } = renderHook(({ open }) => useUnread(open), { initialProps: { open: false } });
  await waitFor(() => expect(result.current).toBe(3));
  rerender({ open: true }); expect(result.current).toBe(0);
  mocks.failure = true; rerender({ open: false });
  await waitFor(() => expect(mocks.calls).toBe(2));
  expect(result.current).toBe(3);
});