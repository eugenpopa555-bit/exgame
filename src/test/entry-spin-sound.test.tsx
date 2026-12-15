import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
import { EntrySpinGate } from '@/components/exg/EntrySpin';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  sounds: { press: vi.fn(), reel: vi.fn(), win: vi.fn(), none: vi.fn(), box: vi.fn(), boxOpen: vi.fn(), card: vi.fn() },
}));
vi.mock('@/lib/menu-sounds', () => ({ spinSounds: mocks.sounds }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ userId: 'player-1', refresh: vi.fn() }) }));
vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ lang: 'ro' }) }));
vi.mock('@/lib/entry-flow', () => ({ useGateReport: () => undefined }));
vi.mock('@/lib/entry-gifts', () => ({ useEntryPass: () => ({ active: true, loading: false, used: vi.fn() }) }));
vi.mock('@/lib/avatar-selection', () => ({ equipAvatar: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ useRouterState: () => false }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

beforeEach(() => { vi.clearAllMocks(); });

async function spinWith(result: Record<string, unknown>) {
  mocks.rpc.mockImplementation(async (name: string) => name === 'entry_spin_status'
    ? { data: { enabled: true, cost: 100, balance: 0, freeDone: false, paidDone: false }, error: null }
    : { data: result, error: null });
  render(<QueryClientProvider client={new QueryClient()}><EntrySpinGate /></QueryClientProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'ÎNVÂRTE' }));
}

it('sounds at the tap, ticks while the reel turns and rings for a diamond win', async () => {
  await spinWith({ outcome: 'd5', diamonds: 5, balance: 5, cost: 0 });
  // The press sound must start inside the tap, before the answer arrives, or phones keep the reel silent.
  expect(mocks.sounds.press).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(mocks.sounds.reel).toHaveBeenCalledTimes(1));
  const [times, ms] = mocks.sounds.reel.mock.calls[0] as [number[], number];
  expect(times.length).toBeGreaterThan(15);
  expect(ms).toBe(4600);
  await waitFor(() => expect(mocks.sounds.win).toHaveBeenCalledWith(5), { timeout: 7000 });
  expect(mocks.sounds.none).not.toHaveBeenCalled();
}, 12000);

it('plays the no-win sound, never the win one, when nothing was won', async () => {
  await spinWith({ outcome: 'none', diamonds: 0, balance: 0, cost: 0 });
  await waitFor(() => expect(mocks.sounds.none).toHaveBeenCalledTimes(1), { timeout: 7000 });
  expect(mocks.sounds.win).not.toHaveBeenCalled();
}, 12000);

it('sounds when the box drops and when it is opened', async () => {
  await spinWith({ outcome: 'box', diamonds: 0, balance: 0, cost: 0, badge: 'vip', days: 5 });
  await waitFor(() => expect(mocks.sounds.box).toHaveBeenCalledTimes(1), { timeout: 7000 });
  fireEvent.click(screen.getByRole('button', { name: 'Deschide cutia' }));
  expect(mocks.sounds.boxOpen).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(mocks.sounds.card).toHaveBeenCalledTimes(1), { timeout: 3000 });
}, 14000);
