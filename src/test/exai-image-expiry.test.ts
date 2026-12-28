import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IMAGE_TTL_MS, leftLabel, minutesLeft } from '@/lib/exai-image-expiry';

const state = vi.hoisted(() => ({ rows: [] as { path: string; expires_at: string | null; expired_at: string | null }[], inserted: [] as Record<string, unknown>[], removed: [] as string[][], claimed: [] as { id: string; path: string }[], removeFails: false, marked: 0 }));
vi.mock('@/integrations/supabase/client.server', () => {
  const table = () => {
    const q = {
      insert: (row: Record<string, unknown>) => { state.inserted.push(row); return Promise.resolve({ error: null }); },
      select: () => q, eq: () => q, in: () => Promise.resolve({ data: state.rows, error: null }),
      update: () => ({ in: () => ({ not: () => { state.marked += 1; return Promise.resolve({ error: null }); } }) }),
    };
    return q;
  };
  return { supabaseAdmin: { from: table, rpc: () => Promise.resolve({ data: state.claimed, error: null }), storage: { from: () => ({ remove: (paths: string[]) => { state.removed.push(paths); return Promise.resolve({ error: state.removeFails ? new Error('x') : null }); } }) } } };
});
import { imageLinkSeconds, imageStates, purgeExpiredImages, registerTemporaryImage } from '@/lib/exai-image-expiry.server';

const OWNER = '11111111-1111-4111-8111-111111111111';
const path = `${OWNER}/gen-abc.jpg`;
const NOW = Date.parse('2026-12-28T10:00:00Z');
beforeEach(() => { state.rows = []; state.inserted = []; state.removed = []; state.claimed = []; state.removeFails = false; state.marked = 0; });

describe('temporary generated pictures', () => {
  it('a new generated picture expires exactly 24 hours after it was made', async () => {
    expect(IMAGE_TTL_MS).toBe(24 * 60 * 60 * 1000);
    expect(await registerTemporaryImage(OWNER, path, 10, NOW)).toBe(true);
    expect(state.inserted[0]?.['expires_at']).toBe('2026-12-29T10:00:00.000Z');
    expect(await registerTemporaryImage(OWNER, '22222222-2222-4222-8222-222222222222/gen-x.jpg', 10, NOW)).toBe(false);
  });
  it('pictures without a term, such as every older or saved picture, are permanent', async () => {
    state.rows = [{ path, expires_at: null, expired_at: null }];
    expect(await imageStates(OWNER, [path, `${OWNER}/gen-old.jpg`], NOW)).toEqual([{ path, expiresAt: null, expired: false }, { path: `${OWNER}/gen-old.jpg`, expiresAt: null, expired: false }]);
    expect(await imageLinkSeconds(OWNER, path, 3600, NOW)).toBe(3600);
  });
  it('an unsaved picture is unreadable from the moment its term passes, and its link never outlives the term', async () => {
    state.rows = [{ path, expires_at: new Date(NOW + 120_000).toISOString(), expired_at: null }];
    expect(await imageLinkSeconds(OWNER, path, 3600, NOW)).toBe(120);
    state.rows = [{ path, expires_at: new Date(NOW).toISOString(), expired_at: null }];
    expect(await imageLinkSeconds(OWNER, path, 3600, NOW)).toBe(0);
    expect((await imageStates(OWNER, [path], NOW))[0]?.expired).toBe(true);
  });
  it('the job removes only claimed expired files and retries after a storage failure', async () => {
    state.claimed = [{ id: 'a', path }];
    state.removeFails = true;
    expect(await purgeExpiredImages()).toEqual({ expired: 1, removed: 0 });
    expect(state.marked).toBe(0);
    state.removeFails = false;
    expect(await purgeExpiredImages()).toEqual({ expired: 1, removed: 1 });
    expect(state.removed.at(-1)).toEqual([path]);
    expect(state.marked).toBe(1);
  });
  it('shows the time left', () => {
    expect(leftLabel(minutesLeft('2026-12-29T09:12:00Z', NOW))).toBe('23 h 12 min');
    expect(leftLabel(minutesLeft('2026-12-28T10:05:00Z', NOW))).toBe('5 min');
    expect(minutesLeft('2026-12-28T09:00:00Z', NOW)).toBe(0);
  });
});
