import { supabase } from '@/integrations/supabase/client';

type ChatError = { code?: string; message?: string } | null;

export function expiredChatSession(error: ChatError) {
  return error?.code === 'PGRST301' || error?.code === 'PGRST303' || /jwt.*expired|token.*expired/i.test(error?.message ?? '');
}

/** Retry only a rejected expired token, never network failures or committed sends. */
export async function withChatSession<T extends { error: ChatError }>(request: () => PromiseLike<T>): Promise<T> {
  const result = await request();
  if (!expiredChatSession(result.error)) return result;
  const { data, error } = await supabase.auth.refreshSession();
  return !error && data.session ? await request() : result;
}