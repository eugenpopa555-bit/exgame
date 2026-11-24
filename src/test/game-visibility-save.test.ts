import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const single = vi.fn();
  const select = vi.fn(() => ({ single }));
  const eq = vi.fn(() => ({ select }));
  const update = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ update }));
  return { from, update, eq, select, single };
});
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from } }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ ready: true, userId: 'test' }) }));
import { saveGameVisibility } from '@/lib/game-schedule';

beforeEach(() => vi.clearAllMocks());

it.each([false, true])('persists visibility %s immediately and reads back the saved setting', async visible => {
  mocks.single.mockResolvedValue({ data: { game: 'last-zone', visible }, error: null });
  await expect(saveGameVisibility('last-zone', visible)).resolves.toEqual({ game: 'last-zone', visible });
  expect(mocks.from).toHaveBeenCalledWith('game_schedules');
  expect(mocks.update).toHaveBeenCalledWith({ visible, updated_at: expect.any(String) });
  expect(mocks.eq).toHaveBeenCalledWith('game', 'last-zone');
});

it('does not report hidden when a write fails or affects no row', async () => {
  mocks.single.mockResolvedValue({ data: null, error: { message: 'denied' } });
  await expect(saveGameVisibility('last-zone', false)).rejects.toThrow('not saved');
});

it('does not report success when the stored visibility differs', async () => {
  mocks.single.mockResolvedValue({ data: { game: 'last-zone', visible: true }, error: null });
  await expect(saveGameVisibility('last-zone', false)).rejects.toThrow('not saved');
});