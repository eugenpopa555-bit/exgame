import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ sign: vi.fn(), storage: vi.fn() }));
vi.mock('@/lib/media.functions', () => ({ signMedia: mocks.sign }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { storage: { from: () => ({ createSignedUrl: mocks.storage }) } } }));
import { signedUrl, useSignedUrl } from '@/lib/storage';
afterEach(() => { cleanup(); mocks.sign.mockReset(); mocks.storage.mockReset(); });

it('a failed display signing request throws instead of becoming a successful missing photo', async () => {
  mocks.sign.mockRejectedValueOnce(new Error('temporary signer failure'));
  await expect(signedUrl('avatars', 'failed-photo')).rejects.toThrow('temporary signer failure');
  mocks.sign.mockResolvedValueOnce({ 'failed-photo': 'https://example.test/recovered.jpg' });
  await expect(signedUrl('avatars', 'failed-photo')).resolves.toBe('https://example.test/recovered.jpg');
});
it('mounted media recovers from one temporary failed signing request without changing its path', async () => {
  mocks.sign.mockRejectedValueOnce(new Error('temporary signer failure')).mockResolvedValue({ 'retry-photo': 'https://example.test/retry.jpg' });
  const { result } = renderHook(() => useSignedUrl('avatars', 'retry-photo'));
  await waitFor(() => expect(result.current).toBe('https://example.test/retry.jpg'), { timeout: 3000 });
  expect(mocks.sign).toHaveBeenCalledTimes(2);
});
it('a path change cannot show the previous player photo while the replacement read fails', async () => {
  mocks.sign.mockResolvedValueOnce({ 'old-photo': 'https://example.test/old.jpg' });
  const { result, rerender } = renderHook(({ path }) => useSignedUrl('avatars', path), { initialProps: { path: 'old-photo' } });
  await waitFor(() => expect(result.current).toBe('https://example.test/old.jpg'));
  mocks.sign.mockRejectedValue(new Error('new photo temporarily unavailable'));
  rerender({ path: 'new-photo' });
  expect(result.current).toBeNull();
});
it('a failed refresh preserves the same-resource last confirmed private photo', async () => {
  mocks.storage.mockResolvedValueOnce({ data: { signedUrl: 'https://example.test/private.jpg' }, error: null }).mockResolvedValue({ data: null, error: new Error('temporary storage failure') });
  const { result } = renderHook(() => useSignedUrl('chat-images', 'private-photo'));
  await waitFor(() => expect(result.current).toBe('https://example.test/private.jpg'));
  await expect(signedUrl('chat-images', 'private-photo')).rejects.toThrow('temporary storage failure');
  expect(result.current).toBe('https://example.test/private.jpg');
});
it('online recovery is read-only and bounded until a connection event', async () => {
  mocks.storage.mockResolvedValue({ data: null, error: new Error('temporary storage failure') });
  const { result } = renderHook(() => useSignedUrl('site-media', 'recover-on-online'));
  await waitFor(() => expect(mocks.storage).toHaveBeenCalledTimes(3), { timeout: 4500 });
  expect(result.current).toBeNull();
  mocks.storage.mockResolvedValue({ data: { signedUrl: 'https://example.test/site.jpg' }, error: null });
  await act(async () => { window.dispatchEvent(new Event('online')); });
  await waitFor(() => expect(result.current).toBe('https://example.test/site.jpg'));
  expect(mocks.storage).toHaveBeenCalledTimes(4);
});