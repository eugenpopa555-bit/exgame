import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isRaceFinishJpeg, RACE_FINISH_PHOTO_MAX_BYTES, raceFinishPhotoPath } from '@/lib/race-finish';

const room = '11111111-1111-4111-8111-111111111111';
const winner = '22222222-2222-4222-8222-222222222222';
const upload = readFileSync('src/lib/race-finish.functions.ts', 'utf8');
const sql = readFileSync('drizzle/migrations/0041_race_finish_photos.sql', 'utf8');

describe('DEMO finish photographs', () => {
  it('uses the same rematch-specific private path as the database trigger', () => {
    expect(raceFinishPhotoPath(room.toUpperCase(), '1970-01-01T00:00:01.234Z', winner.toUpperCase())).toBe(`${room}/1234/${winner}.jpg`);
    expect(sql).toContain("floor(extract(epoch from NEW.starts_at)*1000)::bigint::text");
    expect(sql).toContain("NEW.id::text||'/'||");
    expect(sql).toContain("NEW.winner_id::text||'.jpg'");
  });

  it('rejects paths for another room, malformed IDs or an invalid race timestamp', () => {
    expect(raceFinishPhotoPath('../avatars', '1970-01-01T00:00:01.234Z', winner)).toBeNull();
    expect(raceFinishPhotoPath(room, 'not-a-date', winner)).toBeNull();
    expect(raceFinishPhotoPath(room, '1970-01-01T00:00:01.234Z', 'other-player')).toBeNull();
  });

  it('accepts only bounded JPEG captures with complete markers', () => {
    const jpeg = new Uint8Array(2048);
    jpeg.set([0xff, 0xd8, 0xff]);
    jpeg.set([0xff, 0xd9], jpeg.length - 2);
    expect(isRaceFinishJpeg(jpeg)).toBe(true);
    expect(isRaceFinishJpeg(jpeg.slice(0, -1))).toBe(false);
    expect(isRaceFinishJpeg(new Uint8Array(2048))).toBe(false);
    expect(isRaceFinishJpeg(new Uint8Array(RACE_FINISH_PHOTO_MAX_BYTES + 1))).toBe(false);
  });

  it('allows only the confirmed winner with a finished accepted pilot row to upload', () => {
    expect(upload).toContain('room.winner_id !== context.userId');
    expect(upload).toContain("member.role !== 'player' || member.status !== 'accepted' || !member.finished_at");
    expect(upload).toContain("Date.parse(room.starts_at) !== Date.parse(startsAt)");
    expect(upload).toContain("db.storage.from('race-results').upload");
    expect(upload).toContain(".eq('winner_id', context.userId)");
  });

  it('keeps every participant in the Telegram versus caption and result snapshot', () => {
    expect(sql).toContain("SELECT string_agg(coalesce(nullif(value->>'nickname',''),'Jucător'),' vs ' ORDER BY ordinality) INTO participants");
    expect(sql).toContain("m.role='player' AND m.status='accepted'");
    expect(sql).toContain("E'\\n👥 '||coalesce(participants,'—')");
    expect(sql).not.toContain('LIMIT 2');
  });
});
