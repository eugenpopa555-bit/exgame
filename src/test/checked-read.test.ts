import { expect, it, vi } from 'vitest';
import { checkedRead, commitRead } from '@/lib/checked-read';

it('failed history reads cannot clear messages or mark the conversation read', async () => {
  const commit = vi.fn();
  await expect(commitRead(Promise.resolve({ data: null, error: new Error('temporary history failure') }), commit)).rejects.toThrow('temporary history failure');
  expect(commit).not.toHaveBeenCalled();
});
it('a confirmed empty history is still committed once', async () => {
  const commit = vi.fn();
  await commitRead(Promise.resolve({ data: [], error: null }), commit);
  expect(commit).toHaveBeenCalledExactlyOnceWith([]);
});
it('failed record reads never become successful missing records', async () => {
  await expect(checkedRead(Promise.resolve({ data: null, error: new Error('temporary read failure') }))).rejects.toThrow('temporary read failure');
});