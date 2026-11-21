import { afterEach, beforeEach, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { mergeMusicTracks, musicRecommendationQuery } from '@/lib/music';

const one = '11111111-1111-4111-8111-111111111111';
const two = '22222222-2222-4222-8222-222222222222';
let db: PGlite;
beforeEach(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA public,auth TO authenticated,anon; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated,anon;`);
  await db.exec(readFileSync('drizzle/migrations/0080_youtube_music_favorites.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0086_music_community_playlist.sql', 'utf8'));
  await db.exec(`SET ROLE authenticated; SET test.uid='${one}';`);
});
afterEach(async () => { await db.close(); });

it('publishes each saved favorite into the shared playlist without exposing the other player favorites or identity', async () => {
  await db.exec(`INSERT INTO music_favorites VALUES('${one}','nOeJuoFs6sM','Камин','EMIN',now()); SET test.uid='${two}';`);
  expect((await db.query('SELECT * FROM music_favorites')).rows).toEqual([]);
  expect((await db.query('SELECT * FROM music_community_tracks(0)')).rows).toEqual([{ video_id: 'nOeJuoFs6sM', title: 'Камин', channel_title: 'EMIN', favorites_count: 1 }]);
});

it('deduplicates shared favorites and keeps a song until the last player removes their favorite', async () => {
  await db.exec(`INSERT INTO music_favorites VALUES('${one}','nOeJuoFs6sM','Камин','EMIN',now());
    SET test.uid='${two}'; INSERT INTO music_favorites VALUES('${two}','nOeJuoFs6sM','Камин','EMIN',now());`);
  expect((await db.query('SELECT favorites_count FROM music_community_tracks(0)')).rows).toEqual([{ favorites_count: 2 }]);
  await db.exec(`DELETE FROM music_favorites WHERE video_id='nOeJuoFs6sM';`);
  expect((await db.query('SELECT favorites_count FROM music_community_tracks(0)')).rows).toEqual([{ favorites_count: 1 }]);
  await db.exec(`SET test.uid='${one}'; DELETE FROM music_favorites WHERE video_id='nOeJuoFs6sM';`);
  expect((await db.query('SELECT * FROM music_community_tracks(0)')).rows).toEqual([]);
});

it('rejects anonymous playlist access and paginates unique songs', async () => {
  await db.exec(`INSERT INTO music_favorites VALUES('${one}','nOeJuoFs6sM','Камин','EMIN',now());`);
  expect((await db.query('SELECT * FROM music_community_tracks(100)')).rows).toEqual([]);
  await db.exec('RESET ROLE; SET ROLE anon;');
  await expect(db.query('SELECT * FROM music_community_tracks(0)')).rejects.toThrow();
});

it('seeds suggestions from own recent searches, then own favorite artist, and merges without duplicate songs', () => {
  const song = { videoId: 'nOeJuoFs6sM', title: 'Камин', channelTitle: 'EMIN' };
  expect(musicRecommendationQuery(['F.Charm'], [song])).toBe('F.Charm');
  expect(musicRecommendationQuery([], [song])).toBe('EMIN');
  expect(musicRecommendationQuery([], [])).toBe('');
  expect(mergeMusicTracks([song], [song])).toEqual([song]);
});