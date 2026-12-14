import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './auth';

export const coinBankKey = (userId: string | null | undefined) => ['coin-bank', userId] as const;

/** The caller's own coin balance; the database lets a player read only their own row. */
export function useCoinBalance() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: coinBankKey(userId), enabled: !!userId, staleTime: 0, retry: 1,
    queryFn: async (): Promise<number> => {
      const { data, error } = await supabase.from('coin_wallets').select('balance').eq('user_id', userId ?? '').maybeSingle();
      if (error) throw new Error(error.message);
      return data?.balance ?? 0;
    },
  });
}
