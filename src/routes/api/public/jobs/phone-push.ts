import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

export const Route = createFileRoute('/api/public/jobs/phone-push')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const denied = await authenticateCronRequest(request);
    if (denied) return denied;
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error: enqueueError } = await db.rpc('enqueue_scheduled_gaming_alerts');
    if (enqueueError) return Response.json({ error: 'Gaming reminders unavailable' }, { status: 503 });
    const { runPhonePush } = await import('@/lib/phone-push.server');
    const result = await runPhonePush();
    if (result instanceof Response) return result;
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } } },
});
