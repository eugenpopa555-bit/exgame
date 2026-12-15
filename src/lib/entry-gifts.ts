import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';

export type EntryGiftKind = 'spin' | 'cube' | 'training' | 'outfit';
type EntryGifts = Record<EntryGiftKind, boolean>;

/**
 * Who gets an entry screen: every player, but an administrator only while the owner has prepared a one-off for that account.
 * `used` forgets the one-off just consumed so the administrator's ordinary daily screen never follows it.
 */
export function useEntryPass(kind: EntryGiftKind) {
  const { userId, profile, isAdmin } = useAuth();
  const client = useQueryClient();
  const key = ['entry-gifts', userId] as const;
  const gifts = useQuery({
    queryKey: key, enabled: !!userId && !!profile && isAdmin, staleTime: 5 * 60_000, retry: false, refetchOnWindowFocus: true,
    queryFn: async (): Promise<EntryGifts | null> => {
      const { data, error } = await supabase.rpc('entry_gifts_waiting');
      if (error || !data || typeof data !== 'object') return null;
      const v = data as Record<string, unknown>;
      return { spin: v['spin'] === true, cube: v['cube'] === true, training: v['training'] === true, outfit: v['outfit'] === true };
    },
  });
  const loading = !!userId && (!profile || (isAdmin && gifts.isPending));
  const active = !!userId && !!profile && (!isAdmin || gifts.data?.[kind] === true);
  const used = (refetch = true) => {
    if (!isAdmin) return;
    client.setQueryData<EntryGifts | null>(key, (now) => (now ? { ...now, [kind]: false } : now));
    if (refetch) void client.invalidateQueries({ queryKey: key });
  };
  const recheck = () => { if (isAdmin) void client.invalidateQueries({ queryKey: key }); };
  return { active, loading, used, recheck };
}
