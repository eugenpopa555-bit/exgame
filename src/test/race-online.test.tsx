import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), search: vi.fn(), open: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: unknown) => ({ ...options as object, useParams: () => ({ id: 'room' }) }),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>, useNavigate: () => vi.fn(),
}));
vi.mock('@tanstack/react-start', () => ({ useServerFn: () => mocks.search }));
vi.mock('@/lib/players.functions', () => ({ searchPlayers: () => {} }));
vi.mock('@/lib/race-finish.functions', () => ({ uploadRaceFinishPhoto: () => {} }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ userId: 'host', ready: true, profile: null }) }));
vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ lang: 'ro' }) }));
vi.mock('@/lib/season-provider', () => ({ useWinter: () => false }));
vi.mock('@/components/exg/FfProfile', () => ({ useFfProfile: () => ({ open: mocks.open, node: null }) }));
vi.mock('@/components/exg/Img', () => ({ StoredAvatar: () => null }));
vi.mock('@/game/diamond-racing/scene', () => ({ DiamondScene: () => null }));
vi.mock('@/game/diamond-racing/cars', () => ({ CarPicker: ({ onConfirm }: { onConfirm: () => void }) => <button aria-label="Confirm car" onClick={onConfirm}>Confirm</button> }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  rpc: mocks.rpc,
  from: (table: string) => {
    const chain = {
      select: () => chain, eq: () => chain, order: () => chain,
      maybeSingle: async () => ({ data: { id: 'room', host_id: 'host', status: 'lobby', starts_at: null } }),
      then: (resolve: (data: unknown) => unknown) => Promise.resolve({ data: table === 'race_room_members' ? [{ room_id: 'room', user_id: 'host', role: 'player', status: 'accepted', nickname: 'Host', avatar: null }] : [] }).then(resolve),
    }; return chain;
  },
  channel: () => { const ch = { on: () => ch, subscribe: () => ch }; return ch; }, removeChannel: vi.fn(),
} }));
import { Route } from '@/routes/gaming.race-room.$id';
const Page = (Route as unknown as { component: React.ComponentType }).component;
beforeEach(() => {
  mocks.rpc.mockReset().mockImplementation(async (name: string) => ({ error: null, data: name === 'race_online_candidates' ? [{ user_id: 'online-player', nickname: 'Online Pilot', level: 55, avatar: null, relation: 'online', status: null, role: null }] : name === 'invite_race_player' ? 'ok' : [] }));
  mocks.search.mockReset().mockResolvedValue({ results: [{ id: 'searched-player', nickname: 'Search Pilot', level: 42, avatar: null }] });
  mocks.open.mockReset();
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }) });
});
afterEach(cleanup);
async function openGlobal() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><Page /></QueryClientProvider>);
  fireEvent.click(await screen.findByRole('button', { name: /INVITĂ PRIETENI/ }));
  fireEvent.click(screen.getByRole('button', { name: /Global/ }));
  return qc;
}
it('Global loads actual online candidates without a search and sends their pilot invitation', async () => {
  await openGlobal();
  fireEvent.click(await screen.findByRole('button', { name: /Online Pilot/ }));
  expect(mocks.open).toHaveBeenCalledWith(expect.objectContaining({ userId: 'online-player' }));
  fireEvent.click(screen.getByRole('button', { name: 'Invită ca pilot' }));
  await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('invite_race_player', { _room: 'room', _user: 'online-player', _role: 'player' }));
  expect(mocks.search).not.toHaveBeenCalled();
});
it('search still finds a player and clearing it restores the online list', async () => {
  await openGlobal();
  await screen.findByRole('button', { name: /Online Pilot/ });
  fireEvent.change(screen.getByPlaceholderText('Nume sau ID Free Fire'), { target: { value: 'Search' } });
  await screen.findByRole('button', { name: /Search Pilot/ });
  expect(mocks.search).toHaveBeenCalledWith({ data: { q: 'Search' } });
  fireEvent.change(screen.getByPlaceholderText('Nume sau ID Free Fire'), { target: { value: '' } });
  await screen.findByRole('button', { name: /Online Pilot/ });
});
it('does not present a loading failure as no online players', async () => {
  mocks.rpc.mockImplementation(async (name: string) => ({ data: [], error: name === 'race_online_candidates' ? new Error('unavailable') : null }));
  await openGlobal();
  await screen.findByRole('alert');
  expect(screen.queryByText('Niciun alt jucător online acum.')).not.toBeInTheDocument();
});
it('lets the host pilot confirm ready through the caller-bound room function', async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><Page /></QueryClientProvider>);
  const ready = await screen.findByRole('button', { name: 'SUNT GATA' });
  fireEvent.click(ready);
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm car' }));
  fireEvent.click(await screen.findByRole('button', { name: /CONTINUĂ/i }));
  await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('set_race_ready', { _room: 'room', _ready: true }));
  expect(screen.getByRole('button', { name: 'Așteptăm piloții' })).toBeDisabled();
});
