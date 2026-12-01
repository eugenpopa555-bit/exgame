import type { PerfRow } from './perf';

const EXPECTED = /^(forbidden|unauthorized|not_found|Rate limited)/i;

/** Best-effort: monitoring must never change the outcome of the call it observes. */
export async function recordServerError(name: string, error: Error) {
  if (EXPECTED.test(error.message) || 'isNotFound' in error || 'isRedirect' in error) return;
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    await Promise.race([
      supabaseAdmin.from('perf_errors').insert({ name: name.slice(0, 80), message: error.message.slice(0, 300) || error.name }),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch { /* the original error is rethrown by the caller */ }
}

export async function savePerfRows(rows: PerfRow[]) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { error } = await supabaseAdmin.rpc('perf_record', { _rows: rows });
  if (error) throw new Error('Monitoring unavailable');
}
