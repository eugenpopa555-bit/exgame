import { afterEach, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'test-only' } } }) } } }));
vi.mock('@/lib/media.functions', () => ({ signMedia: vi.fn() }));
import { uploadImage, prepareImage } from '@/lib/storage';
afterEach(() => vi.unstubAllGlobals());

it('does not mark 100 percent until storage confirms a successful upload', async () => {
  let request: FakeRequest | undefined;
  class FakeRequest {
    upload: { onprogress?: (event: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
    status = 200;
    timeout = 0;
    onload?: () => void;
    open() {}
    setRequestHeader() {}
    send() { request = this; }
  }
  vi.stubGlobal('XMLHttpRequest', FakeRequest);
  const progress = vi.fn();
  const pending = uploadImage('chat-images', 'test', new Blob(['photo'], { type: 'image/jpeg' }), progress);
  await vi.waitFor(() => expect(request).toBeDefined());
  if (!request) throw new Error('Upload missing');
  request.upload.onprogress?.({ lengthComputable: true, loaded: 5, total: 5 });
  expect(progress).toHaveBeenLastCalledWith(99);
  request.onload?.();
  expect(await pending).toMatch(/\.jpg$/);
  expect(progress).toHaveBeenLastCalledWith(100);
});

it('returns no image for an undecodable capture rather than uploading invalid data', async () => {
  vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('unsupported')));
  vi.stubGlobal('Image', class { src = ''; decode() { return Promise.reject(new Error('invalid image')); } });
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:test', revokeObjectURL: vi.fn() });
  expect(await prepareImage(new File(['invalid'], 'camera.heic', { type: 'image/heic' }), 5)).toBeNull();
});