import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';

const overview = {
  at: '2026-12-01T06:00:00Z',
  db: { size_bytes: 82843315, connections: 22, max_connections: 60, commits: 900, rollbacks: 100, cache_hit: 99.5, deadlocks: 0, since: null },
  online: { users: 7, sessions: 9, peak_24h: 12, registered: 45, series: [] },
  windows: { m15: { calls: 20, errors: 1, total_ms: 4000, max_ms: 2500, b: [18, 0, 0, 2, 0] }, h1: { calls: 0, errors: 0, total_ms: 0, max_ms: 0, b: [0, 0, 0, 0, 0] }, h24: { calls: 20, errors: 1, total_ms: 4000, max_ms: 2500, b: [18, 0, 0, 2, 0] } },
  functions: [{ name: 'ffProfile', calls: 20, errors: 1, total_ms: 4000, max_ms: 2500, b: [18, 0, 0, 2, 0] }],
  hours: [], errors: [{ at: '2026-12-01T05:59:00Z', name: 'ffProfile', message: 'Provider timeout' }],
  provider: { ok: 8, error: 2, timeout: 1 }, queues: { telegram: 4, push: 1 }, queries: [],
};
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(async () => ({ data: overview, error: null })) } }));
vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ lang: 'ro' }) }));
vi.mock('@/lib/data', () => ({ fmtDate: (s: string) => s }));

it('shows the measured numbers: online players, average, 95%, error rate and provider failures', async () => {
  const { PerformanceAdmin } = await import('@/components/exg/PerformanceAdmin');
  render(<QueryClientProvider client={new QueryClient()}><PerformanceAdmin /></QueryClientProvider>);
  expect(await screen.findByText('Jucători conectați')).toBeTruthy();
  expect(screen.getByText('7')).toBeTruthy();
  expect(screen.getAllByText('200 ms').length).toBe(3);
  expect(screen.getAllByText('< 3000 ms').length).toBe(3);
  expect(screen.getAllByText('1 (5%)').length).toBe(2);
  expect(screen.getByText('22 / 60')).toBeTruthy();
  expect(screen.getByText('10%')).toBeTruthy();
  expect(screen.getByText('8')).toBeTruthy();
  expect(screen.getByText('3')).toBeTruthy();
  expect(screen.getByText(/Provider timeout/)).toBeTruthy();
});
