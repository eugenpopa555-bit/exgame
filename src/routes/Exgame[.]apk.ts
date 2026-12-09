import { createFileRoute } from '@tanstack/react-router';
import androidApk from '@/assets/exgame-android-1.6.apk.asset.json';

/** Keeps the old installer address working by sending it to the current Android build. */
export const Route = createFileRoute('/Exgame.apk')({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: () => new Response(null, { status: 302, headers: { Location: androidApk.url, 'Cache-Control': 'no-store' } }),
    },
  },
});
