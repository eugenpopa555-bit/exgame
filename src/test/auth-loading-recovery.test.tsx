import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ failProfile: false, failMembers: false, failSession: false, nickname: 'Verified player', role: true, setLang: vi.fn() }));
vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ lang: 'ro', setLang: mocks.setLang }) }));
vi.mock('@/lib/exg.functions', () => ({ refreshMyFf: vi.fn() }));
vi.mock('@/lib/native-push', () => ({ disconnectPhone: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: {
    getSession: async () => {
      if (mocks.failSession) throw new Error('session temporarily unavailable');
      return { data: { session: { user: { id: 'caller-1' } } }, error: null };
    },
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
  },
  rpc: async () => ({ data: mocks.role, error: null }),
  from: (table: string) => {
    let leader = false;
    const result = () => {
      if (table === 'profiles') return { data: mocks.failProfile ? null : { id: 'caller-1', ff_nickname: mocks.nickname, ff_uid: null, ff_guild_id: 'guild-1', lang: 'ro', banned: false }, error: mocks.failProfile ? new Error('profile read failed') : null };
      if (table === 'clan_members') return { data: mocks.failMembers ? null : [{ clan_id: 'clan-1', role: 'member', status: 'active' }], error: mocks.failMembers ? new Error('membership read failed') : null };
      return { data: leader ? null : { id: 'clan-1', guild_id: 'guild-1', name: 'Verified clan', status: 'approved' }, error: null };
    };
    const query = {
      select: () => query,
      eq: (column: string) => { if (column === 'leader_id') leader = true; return query; },
      in: () => query, order: () => query, limit: () => query,
      maybeSingle: async () => result(),
      then: (resolve: (value: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(resolve),
    };
    return query;
  },
} }));
import { AuthProvider, useAuth } from '@/lib/auth';
let snapshot: ReturnType<typeof useAuth> | undefined;
function Probe() { snapshot = useAuth(); return null; }
beforeEach(() => { snapshot = undefined; mocks.failProfile = false; mocks.failMembers = false; mocks.failSession = false; mocks.nickname = 'Verified player'; mocks.role = true; });
afterEach(cleanup);

it('temporary account reads preserve the confirmed profile and clan, while privilege checks fail closed', async () => {
  render(<AuthProvider><Probe/></AuthProvider>);
  await waitFor(() => expect(snapshot?.ready).toBe(true));
  expect(snapshot?.profile?.ff_nickname).toBe('Verified player');
  expect(snapshot?.membership?.clan?.name).toBe('Verified clan');
  mocks.failProfile = true;
  const current = snapshot;
  if (!current) throw new Error('Account was not loaded');
  await act(async () => { await current.refresh(); });
  expect(snapshot?.profile?.ff_nickname).toBe('Verified player');
  expect(snapshot?.membership?.clan?.name).toBe('Verified clan');
  expect(snapshot?.isAdmin).toBe(false);
});

it('a partial membership failure never commits a mismatched new identity and old clan', async () => {
  render(<AuthProvider><Probe/></AuthProvider>);
  await waitFor(() => expect(snapshot?.ready).toBe(true));
  mocks.nickname = 'Updated player'; mocks.failMembers = true;
  const current = snapshot;
  if (!current) throw new Error('Account was not loaded');
  await act(async () => { await current.refresh(); });
  expect(snapshot?.profile?.ff_nickname).toBe('Verified player');
  mocks.failMembers = false;
  await act(async () => { await current.refresh(); });
  expect(snapshot?.profile?.ff_nickname).toBe('Updated player');
});

it('a rejected initial session can be retried instead of leaving Home permanently unready', async () => {
  mocks.failSession = true;
  render(<AuthProvider><Probe/></AuthProvider>);
  const retry = await screen.findByRole('button');
  mocks.failSession = false;
  fireEvent.click(retry);
  await waitFor(() => expect(snapshot?.ready).toBe(true));
  expect(snapshot?.profile?.id).toBe('caller-1');
});