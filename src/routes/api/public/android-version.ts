import { createFileRoute } from '@tanstack/react-router';

/** Public, read-only: which Android build the administrator published, for the in-app update check. */
export const Route = createFileRoute('/api/public/android-version')({
  staticData: { sitemap: false },
  server: { handlers: { GET: async () => {
    const headers = { 'Cache-Control': 'no-store' };
    try {
      const { currentApk } = await import('@/lib/apk-release.server');
      const release = await currentApk();
      if (!release) return Response.json({ versionCode: 0 }, { headers });
      return Response.json({ versionCode: release.versionCode, versionName: release.versionName, changes: [], apkUrl: 'https://exgame.app/Exgame.apk' }, { headers });
    } catch { return Response.json({ versionCode: 0 }, { status: 503, headers }); }
  } } },
});
