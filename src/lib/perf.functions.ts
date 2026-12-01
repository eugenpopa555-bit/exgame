import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { savePerfRows } from './perf.server';

const count = z.number().int().min(0).max(5000);
const perfRows = z.object({
  rows: z.array(z.object({
    name: z.string().regex(/^[A-Za-z0-9_$]{1,80}$/), calls: count.min(1), errors: count,
    total_ms: z.number().int().min(0).max(600_000_000), max_ms: z.number().int().min(0).max(120_000),
    b0: count, b1: count, b2: count, b3: count, b4: count,
  }).refine((r) => r.errors <= r.calls && r.b0 + r.b1 + r.b2 + r.b3 + r.b4 === r.calls)).min(1).max(80),
});

/** Signed-in browsers send one batch a minute of the response times they measured. */
export const reportPerf = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => perfRows.parse(input))
  .handler(async ({ data }) => { await savePerfRows(data.rows); return { ok: true as const }; });
