import { createFileRoute } from '@tanstack/react-router';
import { raceResultPlayers } from '@/lib/race-result';

export const Route = createFileRoute('/api/public/race-result-image/$id')({
  staticData: { sitemap: false },
  server: { handlers: { GET: async ({ params }) => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(params.id)) return new Response('Not found', { status: 404 });
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data, error } = await db.from('race_results').select('id, winner_id, winner_name, players, finish_image_path').eq('id', params.id).maybeSingle();
    if (error) return new Response('Unavailable', { status: 503 });
    const players = raceResultPlayers(data?.players);
    if (!data || !players.some(player => player.user_id === data.winner_id)) return new Response('Not found', { status: 404 });
    const { renderRaceResultImage } = await import('@/lib/race-result-image.server');
    try {
      const bytes = await renderRaceResultImage({ winnerId: data.winner_id, players, finishImagePath: data.finish_image_path });
      return new Response(bytes, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    } catch (error) {
      console.error('Race result photo unavailable', error);
      return new Response('Photo not yet available', { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '120' } });
    }
  } } },
});
