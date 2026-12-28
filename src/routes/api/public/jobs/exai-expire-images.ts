import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

/** Hourly: removes EX AI generated pictures left unsaved for 24 hours. Callable only by the managed scheduler. */
export const Route = createFileRoute('/api/public/jobs/exai-expire-images')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const denied = await authenticateCronRequest(request);
    if (denied) return denied;
    try {
      const { purgeExpiredImages } = await import('@/lib/exai-image-expiry.server');
      return Response.json(await purgeExpiredImages(200), { headers: { 'Cache-Control': 'no-store' } });
    } catch {
      return Response.json({ error: 'EX AI: expired pictures unavailable' }, { status: 503 });
    }
  } } },
});
