import { describe, expect, it } from 'vitest';
import { supportCodeSeconds, supportImage, supportOpen } from '@/lib/support';

describe('support recovery code', () => {
  const issued = Date.parse('2026-11-30T10:00:00.000Z');
  const expiresAt = new Date(issued + 60_000).toISOString();

  it('works for one minute after the administrator sends it', () => {
    expect(supportCodeSeconds(expiresAt, issued)).toBe(60);
    expect(supportCodeSeconds(expiresAt, issued + 59_000)).toBe(1);
  });

  it('is invalid once the minute has passed', () => {
    expect(supportCodeSeconds(expiresAt, issued + 60_000)).toBe(0);
    expect(supportCodeSeconds(expiresAt, issued + 61_000)).toBe(0);
    expect(supportCodeSeconds(null, issued)).toBe(0);
  });
});

describe('support conversation input', () => {
  it('accepts only a numeric Free Fire ID', () => {
    expect(supportOpen.safeParse({ uid: '123456789', lang: 'ro' }).success).toBe(true);
    expect(supportOpen.safeParse({ uid: '12ab', lang: 'ro' }).success).toBe(false);
  });

  it('accepts only JPEG screenshots', () => {
    const key = { ticketId: '7b0f5c0e-6a0e-4f3f-9d5e-0c7b1b3f9a11', secret: 'a'.repeat(48) };
    expect(supportImage.safeParse({ ...key, image: 'data:image/jpeg;base64,/9j/4AAQ' }).success).toBe(true);
    expect(supportImage.safeParse({ ...key, image: 'data:image/png;base64,iVBOR' }).success).toBe(false);
  });
});
