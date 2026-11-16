import { describe, it, expect } from 'vitest';
import { decodeRepostPreview, repostPreview } from '@/lib/social-repost';

describe('private repost captures', () => {
  it('accepts only bounded JPEG captures, never arbitrary image URLs', () => {
    expect(repostPreview.safeParse('https://example.com/photo.jpg').success).toBe(false);
    expect(repostPreview.safeParse('data:image/png;base64,AAAA').success).toBe(false);
    expect(decodeRepostPreview('data:image/jpeg;base64,/9j/AA==')).toEqual(new Uint8Array([255,216,255,0]));
    expect(() => decodeRepostPreview('data:image/jpeg;base64,AAAA')).toThrow();
  });
});