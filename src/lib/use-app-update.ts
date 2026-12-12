import { useQuery } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { isPcApp } from '@/lib/pc-app';
import { SITE_FEED_URL, fetchUpdateFeed, updateStatus } from '@/lib/app-update';

/** One shared check of the Admin-published Android build against the installed one. Silent on failure. */
export function useAppUpdate() {
  return useQuery({
    queryKey: ['app-update'],
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
    retry: false,
    queryFn: async () => {
      // The Admin feed describes Android builds only; an iPhone shell must never be told to install an APK.
      // The computer build is installed by hand and must never be replaced by the phone installer.
      const native = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' && !isPcApp();
      const [info, uploaded] = await Promise.all([
        native ? App.getInfo().catch(() => null) : Promise.resolve(null),
        fetchUpdateFeed(SITE_FEED_URL),
      ]);
      return updateStatus(native, info ? Number(info.build) : null, uploaded);
    },
  });
}
