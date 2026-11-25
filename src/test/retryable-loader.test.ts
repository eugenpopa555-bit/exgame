import { expect, it, vi } from 'vitest';
import { retryableLoader } from '@/lib/retryable-loader';

it('a failed server entry import can recover on the next request', async () => {
  const load = vi.fn<() => Promise<{ ready: boolean }>>()
    .mockRejectedValueOnce(new Error('temporary import failure')).mockResolvedValue({ ready: true });
  const read = retryableLoader(load);
  await expect(read()).rejects.toThrow('temporary import failure');
  await expect(read()).resolves.toEqual({ ready: true });
  expect(load).toHaveBeenCalledTimes(2);
});

it('concurrent requests share one import and retain a successful entry', async () => {
  const load = vi.fn(async () => ({ ready: true }));
  const read = retryableLoader(load);
  const first = read(), second = read();
  expect(first).toBe(second);
  await first;
  expect(read()).toBe(first);
  expect(load).toHaveBeenCalledTimes(1);
});