import { createHash } from 'node:crypto';
import { getRequestIP } from '@tanstack/react-start/server';

/** The caller's network address as an opaque key; raw addresses are never stored. */
export function callerKey(): string {
  const ip = getRequestIP({ xForwardedFor: true }) ?? 'unknown';
  return createHash('sha256').update(`rate:${ip}`).digest('hex').slice(0, 32);
}

/**
 * Fixed-window counter in the database. A failing counter allows the action:
 * each limited action keeps its own checks, and an outage must not lock players out.
 */
export async function allowAction(key: string, limit: number, seconds: number): Promise<boolean> {
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data, error } = await supabaseAdmin.rpc('rate_limit_take', { _key: key, _limit: limit, _seconds: seconds });
    if (error) { console.error('Rate limit unavailable', error.message); return true; }
    return data !== false;
  } catch { return true; }
}
