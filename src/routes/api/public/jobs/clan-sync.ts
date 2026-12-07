import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

export const Route = createFileRoute('/api/public/jobs/clan-sync')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const denied = await authenticateCronRequest(request);
    if (denied) return denied;
    const { refreshAffiliationBatch, syncGameClan } = await import('@/lib/clan-sync.server');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    try {
      // The scheduler hangs up after about five seconds and the unfinished work is dropped,
      // so every run does one bounded slice: the two longest-unchecked clans plus four
      // players at once (six lookups in flight), then more players only while time remains.
      const started = Date.now();
      const { data: clans, error: clansError } = await db.from('clans').select('id').in('status', ['approved', 'suspended']).order('api_checked_at', { ascending: true, nullsFirst: true }).limit(2);
      if (clansError) throw new Error('Clan queue unavailable');
      const [first] = await Promise.all([refreshAffiliationBatch(4), Promise.all((clans ?? []).map(c => syncGameClan(c.id)))]);
      let checked = first.checked;
      let verified = first.verified;
      let full = first.checked === 4;
      while (full && Date.now() - started < 2000) {
        const next = await refreshAffiliationBatch(6);
        checked += next.checked;
        verified += next.verified;
        full = next.checked === 6;
      }
      return Response.json({ checked, verified }, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
      return Response.json({ error: 'EX GAMING: clan verification unavailable' }, { status: 503 });
    }
  } } },
});