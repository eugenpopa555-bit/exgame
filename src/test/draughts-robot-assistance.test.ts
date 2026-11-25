import { beforeEach, expect, it, vi } from 'vitest';
import { initialDraughts } from '@/lib/draughts-rules';

const facts = vi.hoisted(() => ({ admin: true, active: true, eligible: true }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@tanstack/react-start', () => {
  const context = {
    userId: 'test-caller',
    supabase: {
      rpc: async () => ({ data: facts.admin, error: null }),
      from: (table: string) => {
        const filters: Array<{ column: string; value: unknown }> = [];
        const query = {
          select: (_columns: string) => query,
          eq: (column: string, value: unknown) => { filters.push({ column, value }); return query; },
          single: async () => ({ data: table === 'profiles' ? { banned: false } : { visible: true }, error: null }),
          limit: async (_count: number) => ({
            data: facts.active && !filters.some(f => f.column === 'reward_eligible' && f.value !== facts.eligible) ? [{ id: 'active-test-match' }] : [],
            error: null,
          }),
        };
        return query;
      },
    },
  };
  return { createServerFn: () => {
    let validate = (value: unknown) => value;
    const builder = {
      middleware: (_middleware: unknown) => builder,
      validator: (fn: (value: unknown) => unknown) => { validate = fn; return builder; },
      handler: (fn: (args: { data: unknown; context: typeof context }) => unknown) =>
        (args: { data: unknown }) => fn({ data: validate(args.data), context }),
    };
    return builder;
  } };
});

import { requestAdminPracticeHint } from '@/lib/draughts-assistance.functions';
beforeEach(() => { facts.admin = true; facts.active = true; facts.eligible = true; });

it('code 55 cannot provide hints during an active reward robot match, even to the administrator', async () => {
  expect(await requestAdminPracticeHint({ data: { code: '55', state: initialDraughts() } })).toEqual({ ok: false, error: 'unavailable' });
});

it('a test-mode server robot match cannot use the separate local-practice assistance', async () => {
  facts.eligible = false;
  expect(await requestAdminPracticeHint({ data: { code: '55', state: initialDraughts() } })).toEqual({ ok: false, error: 'unavailable' });
});

it('the code still cannot authorize an ordinary player', async () => {
  facts.admin = false;
  expect(await requestAdminPracticeHint({ data: { code: '55', state: initialDraughts() } })).toEqual({ ok: false, error: 'forbidden' });
});