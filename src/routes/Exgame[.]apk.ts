import { createFileRoute } from '@tanstack/react-router';
import androidApk from '@/assets/exgame-android-1.6.apk.asset.json';

/** The one installer address: the build published from Admin, otherwise the built-in Android build. */
export const Route = createFileRoute('/Exgame.apk')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => {
        let location = androidApk.url;
        try {
          const { currentApk, apkDownloadUrl } = await import('@/lib/apk-release.server');
          const release = await currentApk();
          const link = release ? await apkDownloadUrl(release.path) : null;
          if (link) location = link;
        } catch { /* The built-in installer keeps downloads working. */ }
        return new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } });
      },
    },
  },
});
