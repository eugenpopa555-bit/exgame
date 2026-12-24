import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseVoiceImageArgs, reserveVoiceImage } from '@/lib/ex-ai-voice-image.server';

const mocks = vi.hoisted(() => ({ paused: vi.fn(), allow: vi.fn() }));
vi.mock('@/lib/ex-ai-credit.server', () => ({ aiCreditsPaused: mocks.paused }));
vi.mock('@/lib/rate-limit.server', () => ({ allowAction: mocks.allow }));
// The owner's limits switch is on in these tests; its own behaviour is covered in ex-ai-limits.test.ts.
vi.mock('@/lib/ex-ai-limits.server', () => ({ allowUsage: mocks.allow }));
vi.mock('@lovable.dev/ai-gateway', () => ({ generateImage: vi.fn(), editImage: vi.fn() }));

describe('pictures asked for during an EX AI voice conversation', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('never starts a picture while the administrator has paused paid AI, and does not use up the daily limit', async () => {
    mocks.paused.mockResolvedValue(true);
    expect(await reserveVoiceImage('player')).toBe('credits');
    expect(mocks.allow).not.toHaveBeenCalled();
  });

  it('counts against the same limit of 2 pictures per day as the written chat', async () => {
    mocks.paused.mockResolvedValue(false);
    mocks.allow.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await reserveVoiceImage('player')).toBe('ok');
    expect(await reserveVoiceImage('player')).toBe('image_limit');
    expect(mocks.allow).toHaveBeenCalledWith('ai-img:player', 2, 86400);
  });

  it('refuses a picture request without a description before any paid call', () => {
    expect(parseVoiceImageArgs('not json')).toBeNull();
    expect(parseVoiceImageArgs('{"prompt":"  ","caption":"x","shape":"wide","edit_last":false}')).toBeNull();
    expect(parseVoiceImageArgs('{"prompt":"a red dragon","caption":"Dragonul tău","shape":"banner","edit_last":"yes"}'))
      .toEqual({ prompt: 'a red dragon', caption: 'Dragonul tău', shape: 'square', edit: false });
  });
});
