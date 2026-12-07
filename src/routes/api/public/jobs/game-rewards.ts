import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

export const Route = createFileRoute('/api/public/jobs/game-rewards')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const denied = await authenticateCronRequest(request);
    if (denied) return denied;
    const token = process.env['NEXUS_API_TOKEN'];
    if (!token) return Response.json({ error: 'EX GAMING: delivery unavailable' }, { status: 503 });
    const { processGameRewards } = await import('@/lib/reward-delivery.server');
    try { return Response.json(await processGameRewards(token), { headers: { 'Cache-Control': 'no-store' } }); }
    catch { return Response.json({ error: 'EX GAMING: delivery temporarily unavailable' }, { status: 503 }); }
  } } },
});