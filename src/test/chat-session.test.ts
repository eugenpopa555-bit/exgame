import { beforeEach, expect, it, vi } from 'vitest';
import { withChatSession } from '@/lib/chat-session';
const refreshSession = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { refreshSession } } }));
beforeEach(() => vi.clearAllMocks());
it('refreshes a rejected expired session once and sends with the renewed session', async () => {
  const request = vi.fn().mockResolvedValueOnce({ error: { code: 'PGRST301', message: 'JWT expired' } }).mockResolvedValueOnce({ error: null });
  refreshSession.mockResolvedValue({ data: { session: {} }, error: null });
  expect((await withChatSession(request)).error).toBeNull();
  expect(refreshSession).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(2);
});
it('never retries a successful send or an ambiguous network error', async () => {
  for (const error of [null, { message: 'Failed to fetch' }, { message: 'Closed' }, { message: 'Forbidden' }]) {
    const request = vi.fn().mockResolvedValue({ error });
    await withChatSession(request);
    expect(request).toHaveBeenCalledTimes(1);
  }
  expect(refreshSession).not.toHaveBeenCalled();
});
it('keeps the failed send if renewal is unavailable', async () => {
  const error = { code: 'PGRST301', message: 'JWT expired' };
  const request = vi.fn().mockResolvedValue({ error });
  refreshSession.mockResolvedValue({ data: { session: null }, error: {} });
  expect((await withChatSession(request)).error).toEqual(error);
  expect(request).toHaveBeenCalledTimes(1);
});