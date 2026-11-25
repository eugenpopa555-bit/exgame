import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

export const Route = createFileRoute('/api/public/jobs/clan-sync')({
  server: { handlers: { POST: async ({ request }) => {
    const denied = await authenticateCronRequest(request);
    if (denied) return denied;
    const { refreshAffiliationBatch, syncGameClan } = await import('@/lib/clan-sync.server');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    try {
      let checked = 0;
      let verified = 0;
      for (let i = 0; i < 12; i++) {
        const result = await refreshAffiliationBatch();
        checked += result.checked;
        verified += result.verified;
        if (result.checked < 6) break;
      }
      const { data: clans, error: clansError } = await db.from('clans').select('id').in('status', ['approved', 'suspended']).order('api_checked_at', { ascending: true, nullsFirst: true }).limit(12);
      if (clansError) throw new Error('Clan queue unavailable');
      for (let i = 0; i < (clans?.length ?? 0); i += 6) await Promise.all((clans ?? []).slice(i, i + 6).map(c => syncGameClan(c.id)));
      return Response.json({ checked, verified }, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
      return Response.json({ error: 'EX GAMING: clan verification unavailable' }, { status: 503 });
    }
  } } },
});