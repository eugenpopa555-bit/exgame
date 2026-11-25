import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  success: vi.fn(),
  rows: [
    { id: 'race-note', user_id: 'player', type: 'race_invite', read: false, created_at: '2026-11-09T19:00:00Z', actor_name: 'Pilot Test', race_room_id: 'room-1', body_ro: 'Invitație la cursă', body_ru: null },
    { id: 'friend-note', user_id: 'player', type: 'friend_request', read: false, created_at: '2026-11-09T18:00:00Z', actor_name: 'Prieten Test', race_room_id: null, friendship_id: null, body_ro: 'Cerere de prietenie', body_ru: null },
  ],
}));

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: unknown) => options,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => mocks.navigate,
}));
vi.mock('@tanstack/react-start', () => ({ useServerFn: () => vi.fn() }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ ready: true, userId: 'player', refresh: vi.fn() }) }));
vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ lang: 'ro', t: (key: string) => ({ notificationsTitle: 'Notificări', noNotifications: 'Nicio notificare', accept: 'Accept', reject: 'Refuz', error: 'Eroare' }[key] ?? key) }) }));
vi.mock('@/components/exg/AppFrame', () => ({ PageHeader: () => null, EmptyState: () => null }));
vi.mock('@/components/exg/FfProfile', () => ({ useFfProfile: () => ({ open: vi.fn() }) }));
vi.mock('@/lib/exg.functions', () => ({ approveWarRequest: vi.fn(), respondInvite: vi.fn(), respondKwRoomInvite: vi.fn() }));
vi.mock('@/lib/players.functions', () => ({ respondFriendRequest: vi.fn() }));
vi.mock('@/lib/storage', () => ({ useSignedUrl: () => null }));
vi.mock('sonner', () => ({ toast: { success: mocks.success, error: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (table === 'game_schedules') return { select: () => ({ order: async () => ({ data: [{ game: 'diamond-racing', visible: true, enabled: true, mode: 'daily', reward_mode: 'test', always_open: true, open_from: '00:00', open_until: '23:59', days: [1,2,3,4,5,6,7] }], error: null }) }) };
      if (table !== 'notifications') throw new Error(`Unexpected table ${table}`);
      return {
        select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: mocks.rows }) }) }) }),
        update: ({ read }: { read: boolean }) => {
          let ids: string[] | undefined;
          const statement = {
            eq: () => statement,
            in: (_column: string, selected: string[]) => { ids = selected; return statement; },
            then: (resolve: (value: { error: null }) => unknown) => {
              mocks.rows.forEach(row => { if (!ids || ids.includes(row.id)) row.read = read; });
              return Promise.resolve({ error: null }).then(resolve);
            },
          };
          return { eq: () => statement };
        },
      };
    },
    rpc: async (name: string) => {
      if (name !== 'respond_race_invite') return { data: false };
      const row = mocks.rows[0]; if (row) row.read = true;
      return { data: 'ok' };
    },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: vi.fn(),
  },
}));

import { Route } from '@/routes/notificari';

const NotificationsPage = (Route as unknown as { component: React.ComponentType }).component;

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><NotificationsPage /></QueryClientProvider>);
}

beforeEach(() => {
  for (const row of mocks.rows) row.read = false;
  mocks.navigate.mockReset();
  mocks.success.mockReset();
});
afterEach(cleanup);

describe('Notifications page actions', () => {
  it('Citește tot clears every unread alert and its own action', async () => {
    renderPage();
    const button = await screen.findByRole('button', { name: 'Citește tot' });
    fireEvent.click(button);
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith('Toate notificările au fost citite'));
    expect(mocks.rows.every(row => row.read)).toBe(true);
    expect(screen.queryByRole('button', { name: 'Citește tot' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
  });

  it('Accept enters the same race room and clears only the race invitation', async () => {
    renderPage();
    const accept = await screen.findByRole('button', { name: 'Accept' });
    await waitFor(() => expect(accept).toBeEnabled());
    fireEvent.click(accept);
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: '/gaming/race-room/$id', params: { id: 'room-1' } }));
    expect(mocks.rows[0]?.read).toBe(true);
    expect(mocks.rows[1]?.read).toBe(false);
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Citește tot' })).toBeInTheDocument();
  });
});
