import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { adjacentMusicTrack, mayPlayYouTube, musicOrientationLock, musicTrackSchema, youtubeVideoId, youtubePlaylistId, rememberMusicSearch, musicHistorySchema } from '@/lib/music';

it('moves between songs and wraps the queue in both directions', () => {
  const first = { videoId: 'nOeJuoFs6sM', title: 'First', channelTitle: 'Artist' };
  const second = { videoId: '6Tuh6ejKSek', title: 'Second', channelTitle: 'Artist' };
  expect(adjacentMusicTrack([first, second], first.videoId, 1)).toEqual(second);
  expect(adjacentMusicTrack([first, second], first.videoId, -1)).toEqual(second);
  expect(adjacentMusicTrack([first, second], second.videoId, 1)).toEqual(first);
  expect(adjacentMusicTrack([], first.videoId, 1)).toBeNull();
});

it('pauses YouTube outside the visible authenticated app and during calls/racing', () => {
  expect(mayPlayYouTube(true, 'player', '/muzica', false)).toBe(true);
  expect(mayPlayYouTube(true, 'player', '/stiri', false)).toBe(false);
  expect(mayPlayYouTube(false, 'player', '/stiri', false)).toBe(false);
  expect(mayPlayYouTube(true, null, '/stiri', false)).toBe(false);
  expect(mayPlayYouTube(true, 'player', '/auth', false)).toBe(false);
  expect(mayPlayYouTube(true, 'player', '/muzica', true)).toBe(false);
  expect(mayPlayYouTube(true, 'player', '/gaming/diamond-racing', false)).toBe(false);
});
it('keeps recent searches and results for restoring the music page', () => {
  expect(rememberMusicSearch(['Meduza', 'Камин'], ' meduza ')).toEqual(['meduza', 'Камин']);
  const history = { recent: ['Камин'], query: 'Камин', items: [{ videoId: 'nOeJuoFs6sM', title: 'КАМИН', channelTitle: 'EminOfficial' }], next: null };
  expect(musicHistorySchema.parse(JSON.parse(JSON.stringify(history)))).toEqual(history);
});
it('validates video identifiers and rejects foreign or credential-bearing links', () => {
  expect(youtubeVideoId('https://youtu.be/jfKfPfyJRdk')).toBe('jfKfPfyJRdk');
  expect(youtubeVideoId('https://evil.example/watch?v=jfKfPfyJRdk')).toBeNull();
  expect(youtubeVideoId('https://user:pass@youtube.com/watch?v=jfKfPfyJRdk')).toBeNull();
  expect(musicTrackSchema.safeParse({ videoId: '../bad', title: 'song', channelTitle: '' }).success).toBe(false);
});
it('accepts shared playlist links from YouTube and YouTube Music only', () => {
  const id = 'PLPsZHoZ0uuorKaKyE69ShxwAj4X1Goa_U';
  expect(youtubePlaylistId(`https://music.youtube.com/playlist?list=${id}`)).toBe(id);
  expect(youtubePlaylistId(`https://www.youtube.com/playlist?list=${id}&si=share`)).toBe(id);
  expect(youtubePlaylistId(id)).toBe(id);
  expect(youtubePlaylistId('https://music.youtube.com/playlist?list=RDCLAK5uy_kb7EBi6y3GrtJri4')).toBeNull();
  expect(youtubePlaylistId(`https://evil.example/playlist?list=${id}`)).toBeNull();
  expect(youtubePlaylistId(`https://user:pass@music.youtube.com/playlist?list=${id}`)).toBeNull();
  expect(youtubePlaylistId('https://music.youtube.com/playlist?list=')).toBeNull();
});
describe('shared playlist access', () => {
  it('lets every signed-in player read the chosen playlist but only the administrator changes or removes it', async () => {
    const db = new PGlite();
    const leader = '11111111-1111-4111-8111-111111111111';
    const member = '22222222-2222-4222-8222-222222222222';
    try {
      await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
        CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.admin',true)='true' $$;
        GRANT USAGE ON SCHEMA public,auth TO authenticated; GRANT EXECUTE ON FUNCTION auth.uid(), public.has_role(uuid,text) TO authenticated;
        CREATE TABLE public.profiles(id uuid PRIMARY KEY); INSERT INTO public.profiles VALUES('${leader}');`);
      await db.exec(readFileSync('drizzle/migrations/0081_music_shared_playlist.sql', 'utf8'));
      await db.exec(readFileSync('drizzle/migrations/0082_music_shared_playlist_delete.sql', 'utf8'));
      await db.exec(`GRANT SELECT, INSERT, UPDATE, DELETE ON public.music_playlist TO authenticated;`);
      await db.exec(`SET ROLE authenticated; SET test.uid='${leader}'; SET test.admin='true';`);
      await db.exec(`INSERT INTO public.music_playlist(id,playlist_id,updated_by) VALUES(true,'PLPsZHoZ0uuorKaKyE69ShxwAj4X1Goa_U','${leader}')`);
      await db.exec(`SET test.admin='false';`);
      expect((await db.query('SELECT playlist_id FROM public.music_playlist')).rows).toEqual([{ playlist_id: 'PLPsZHoZ0uuorKaKyE69ShxwAj4X1Goa_U' }]);
      await db.exec(`UPDATE public.music_playlist SET playlist_id='PLAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'`);
      expect((await db.query('SELECT playlist_id FROM public.music_playlist')).rows).toEqual([{ playlist_id: 'PLPsZHoZ0uuorKaKyE69ShxwAj4X1Goa_U' }]);
      await db.exec(`DELETE FROM public.music_playlist`);
      expect((await db.query('SELECT playlist_id FROM public.music_playlist')).rows).toEqual([{ playlist_id: 'PLPsZHoZ0uuorKaKyE69ShxwAj4X1Goa_U' }]);
      await db.exec(`SET test.uid='${member}';`);
      expect((await db.query('SELECT playlist_id FROM public.music_playlist')).rows).toEqual([{ playlist_id: 'PLPsZHoZ0uuorKaKyE69ShxwAj4X1Goa_U' }]);
      await db.exec(`DELETE FROM public.music_playlist; UPDATE public.music_playlist SET playlist_id='PLAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'`);
      await db.exec(`SET test.uid='${leader}'; SET test.admin='true'; DELETE FROM public.music_playlist`);
      await expect(db.exec(`SET test.uid='${member}'; SET test.admin='false'; INSERT INTO public.music_playlist(id,playlist_id) VALUES(true,'PLBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB')`)).rejects.toThrow();
      await db.exec(`SET test.uid='${leader}'; SET test.admin='true'; INSERT INTO public.music_playlist(id,playlist_id) VALUES(true,'PLCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC')`);
      expect((await db.query('SELECT playlist_id FROM public.music_playlist')).rows).toEqual([{ playlist_id: 'PLCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC' }]);
    } finally { await db.close(); }
  });
});
describe('music favorites ownership', () => {
  it('only lets each authenticated player read/add/delete their own favorite and rejects duplicates', async () => {
    const db = new PGlite();
    const one = '11111111-1111-4111-8111-111111111111';
    const two = '22222222-2222-4222-8222-222222222222';
    try {
      await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT current_setting('request.jwt.claim.sub',true)::uuid $$;
        GRANT USAGE ON SCHEMA public,auth TO authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;`);
      await db.exec(readFileSync('drizzle/migrations/0080_youtube_music_favorites.sql', 'utf8'));
      await db.exec(`SET ROLE authenticated; SET request.jwt.claim.sub='${one}';`);
      await db.query('INSERT INTO music_favorites(user_id,video_id,title,channel_title) VALUES($1,$2,$3,$4)', [one, 'jfKfPfyJRdk', 'Song', 'Artist']);
      expect((await db.query('SELECT video_id FROM music_favorites')).rows).toEqual([{ video_id: 'jfKfPfyJRdk' }]);
      await expect(db.query('INSERT INTO music_favorites(user_id,video_id,title,channel_title) VALUES($1,$2,$3,$4)', [two, 'jfKfPfyJRdk', 'Song', 'Artist'])).rejects.toThrow();
      await expect(db.query('INSERT INTO music_favorites(user_id,video_id,title,channel_title) VALUES($1,$2,$3,$4)', [one, 'jfKfPfyJRdk', 'Song', 'Artist'])).rejects.toThrow();
      await db.exec(`SET request.jwt.claim.sub='${two}';`);
      expect((await db.query('SELECT video_id FROM music_favorites')).rows).toEqual([]);
      expect((await db.query('DELETE FROM music_favorites RETURNING video_id')).rows).toEqual([]);
      await db.exec(`SET request.jwt.claim.sub='${one}';`);
      expect((await db.query('DELETE FROM music_favorites RETURNING video_id')).rows).toEqual([{ video_id: 'jfKfPfyJRdk' }]);
    } finally { await db.close(); }
  });
});
it('locks portrait on the music page and frees rotation only for the video fullscreen', () => {
  const host = document.createElement('div');
  const iframe = document.createElement('iframe');
  host.appendChild(iframe);
  const other = document.createElement('div');
  expect(musicOrientationLock(null, host)).toBe('portrait');
  expect(musicOrientationLock(iframe, host)).toBe('any');
  expect(musicOrientationLock(other, host)).toBe('portrait');
  expect(musicOrientationLock(iframe, null)).toBe('portrait');
});
