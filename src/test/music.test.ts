import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { mayPlayYouTube, musicTrackSchema, youtubeVideoId, rememberMusicSearch, musicHistorySchema } from '@/lib/music';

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