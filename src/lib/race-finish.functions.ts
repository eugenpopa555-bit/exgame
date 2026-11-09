import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { isRaceFinishJpeg, raceFinishPhotoPath } from './race-finish';

/** Only the database-confirmed winner can attach the actual car capture to this rematch. */
export const uploadRaceFinishPhoto = createServerFn({ method: 'POST' })
  .inputValidator((data: FormData) => {
    if (!(data instanceof FormData)) throw new Error('Invalid photo');
    return data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const roomId = data.get('roomId');
    const startsAt = data.get('startsAt');
    const photo = data.get('photo');
    if (typeof roomId !== 'string' || typeof startsAt !== 'string' || !(photo instanceof Blob) || photo.type !== 'image/jpeg') throw new Error('Invalid photo');

    const [{ data: room, error: roomError }, { data: member, error: memberError }] = await Promise.all([
      context.supabase.from('race_rooms').select('id, starts_at, winner_id, status').eq('id', roomId).maybeSingle(),
      context.supabase.from('race_room_members').select('finished_at, role, status').eq('room_id', roomId).eq('user_id', context.userId).maybeSingle(),
    ]);
    if (roomError || memberError || !room || !member || room.winner_id !== context.userId || !room.starts_at || Date.parse(room.starts_at) !== Date.parse(startsAt)) throw new Error('Forbidden');
    if (member.role !== 'player' || member.status !== 'accepted' || !member.finished_at || !['racing', 'finished'].includes(room.status)) throw new Error('Forbidden');

    const path = raceFinishPhotoPath(roomId, room.starts_at, context.userId);
    const bytes = new Uint8Array(await photo.arrayBuffer());
    if (!path || !isRaceFinishJpeg(bytes)) throw new Error('Invalid photo');

    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error: uploadError } = await db.storage.from('race-results').upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
    if (uploadError) throw new Error('Photo unavailable');
    const { error: saveError } = await db.from('race_results').update({ finish_image_path: path }).eq('room_id', roomId).eq('starts_at', room.starts_at).eq('winner_id', context.userId);
    if (saveError) throw new Error('Photo unavailable');
    return { ok: true };
  });
