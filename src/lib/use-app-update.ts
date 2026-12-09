import { useQuery } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { SITE_FEED_URL, fetchUpdateFeed, newestFeed, updateStatus } from '@/lib/app-update';

/** One shared check of the newest published Android build against the installed one. Silent on failure. */
export function useAppUpdate() {
  return useQuery({
    queryKey: ['app-update'],
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
    retry: false,
    queryFn: async () => {
      const native = Capacitor.isNativePlatform();
      const [info, released, uploaded] = await Promise.all([
        native ? App.getInfo().catch(() => null) : Promise.resolve(null),
        fetchUpdateFeed(),
        fetchUpdateFeed(SITE_FEED_URL),
      ]);
      return updateStatus(native, info ? Number(info.build) : null, newestFeed([released, uploaded]));
    },
  });
}
