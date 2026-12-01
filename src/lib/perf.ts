/** Response-time buckets (ms upper edges); the last bucket is everything slower. */
export const PERF_EDGES = [200, 500, 1000, 3000] as const;
export type PerfRow = { name: string; calls: number; errors: number; total_ms: number; max_ms: number; b0: number; b1: number; b2: number; b3: number; b4: number };

export function perfBucket(ms: number): 0 | 1 | 2 | 3 | 4 {
  if (ms < PERF_EDGES[0]) return 0;
  if (ms < PERF_EDGES[1]) return 1;
  if (ms < PERF_EDGES[2]) return 2;
  if (ms < PERF_EDGES[3]) return 3;
  return 4;
}

export function addPerfSample(rows: Map<string, PerfRow>, name: string, ms: number, ok: boolean) {
  const duration = Math.max(0, Math.min(120_000, Math.round(ms)));
  const row = rows.get(name) ?? { name, calls: 0, errors: 0, total_ms: 0, max_ms: 0, b0: 0, b1: 0, b2: 0, b3: 0, b4: 0 };
  row.calls += 1;
  if (!ok) row.errors += 1;
  row.total_ms += duration;
  row.max_ms = Math.max(row.max_ms, duration);
  row[`b${perfBucket(duration)}`] += 1;
  rows.set(name, row);
}

/** Upper edge (ms) of the bucket holding the requested percentile; null without data, Infinity for the open bucket. */
export function perfPercentile(buckets: readonly number[], percentile: number): number | null {
  const total = buckets.reduce((sum, n) => sum + n, 0);
  if (total <= 0) return null;
  const target = total * percentile;
  let seen = 0;
  for (let i = 0; i < buckets.length; i++) {
    seen += buckets[i] ?? 0;
    if (seen >= target) return PERF_EDGES[i] ?? Infinity;
  }
  return Infinity;
}

export const perfAverage = (totalMs: number, calls: number) => (calls > 0 ? Math.round(totalMs / calls) : null);
export const perfErrorRate = (errors: number, calls: number) => (calls > 0 ? Math.round((errors / calls) * 1000) / 10 : null);

const SELF = 'reportPerf';
const pending = new Map<string, PerfRow>();
const names = new Map<string, string>();

/** Browser-side: one finished server call as the player experienced it. */
export function trackServerCall(id: string, name: string | undefined, ms: number, ok: boolean) {
  if (name) names.set(id, name);
  const label = name ?? names.get(id) ?? 'unknown';
  if (label === SELF) return;
  if (pending.size >= 80 && !pending.has(label)) return;
  addPerfSample(pending, label, ms, ok);
}

export function drainPerfSamples(): PerfRow[] {
  const rows = [...pending.values()];
  pending.clear();
  return rows;
}

export function restorePerfSamples(rows: PerfRow[]) {
  for (const row of rows) {
    const current = pending.get(row.name);
    if (!current) { pending.set(row.name, row); continue; }
    current.calls += row.calls; current.errors += row.errors; current.total_ms += row.total_ms; current.max_ms = Math.max(current.max_ms, row.max_ms);
    current.b0 += row.b0; current.b1 += row.b1; current.b2 += row.b2; current.b3 += row.b3; current.b4 += row.b4;
  }
}
