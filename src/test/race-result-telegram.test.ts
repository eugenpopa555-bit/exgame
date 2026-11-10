import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { raceImageName, raceResultPlayers } from '@/lib/race-result';

const sql = readFileSync('drizzle/migrations/0038_telegram_race_result_cards.sql', 'utf8');
const job = readFileSync('src/routes/api/public/jobs/telegram-alerts.ts', 'utf8');
const winner = '11111111-1111-4111-8111-111111111111';
const loser = '22222222-2222-4222-8222-222222222222';

describe('Telegram DEMO race results', () => {
  it('bounds and validates the public player snapshot', () => {
    const rows = Array.from({ length: 8 }, (_, index) => ({ user_id: index === 0 ? winner : loser, nickname: ` Player ${index} `, avatar: null, finished: index === 0 }));
    const players = raceResultPlayers(rows);
    expect(players).toHaveLength(6);
    expect(players[0]).toEqual({ user_id: winner, nickname: 'Player 0', avatar: null, finished: true });
    expect(raceResultPlayers({ private: true })).toEqual([]);
    expect(raceResultPlayers([{ user_id: 'invalid', nickname: 'Hidden' }])).toEqual([]);
  });

  it('keeps decorative player names readable in the JPEG font', () => {
    expect(raceImageName('MD✰ACULA.')).toBe('MD*ACULA.');
    expect(raceImageName('ㅤBRㅤANONIM')).toBe('BR ANONIM');
  });

  it('snapshots every rematch separately and requires a real winner', () => {
    expect(sql).toContain('UNIQUE(room_id, starts_at)');
    expect(sql).toContain("IF NEW.status<>'finished' OR NEW.winner_id IS NULL OR NEW.starts_at IS NULL");
    expect(sql).toContain("'race-result:'||rid::text");
    expect(sql).toContain('ON CONFLICT(room_id,starts_at) DO NOTHING');
  });

  it('queues Telegram only for linked accepted room members, never in-app notifications', () => {
    expect(sql).toContain('JOIN public.telegram_links l ON l.user_id=m.user_id');
    expect(sql).toContain("WHERE m.room_id=NEW.id AND m.status='accepted'");
    expect(sql).not.toContain('INSERT INTO public.notifications');
    expect(sql).toContain("rm.user_id=q.user_id AND rm.status='accepted'");
  });

  it('uses the immutable result JPEG and omits the in-app notification button', () => {
    expect(sql).toContain("'https://exgame.app/api/public/race-result-image/'||rid::text");
    expect(job).toContain("photo ? 'sendPhoto' : 'sendMessage'");
    expect(job).toContain('photo = media.image_path');
    expect(job).toContain("db.storage.from('race-results').download");
    expect(job).toContain("...(raceResult ? {} : { reply_markup:");
  });

  it('builds distinct winner and loser captions in Romanian and Russian', () => {
    expect(sql).toContain("🏆 Câștigător: ");
    expect(sql).toContain("❌ Au pierdut: ");
    expect(sql).toContain("🏆 Победитель: ");
    expect(sql).toContain("❌ Проиграли: ");
    expect(sql).toContain("WHERE value->>'user_id'<>NEW.winner_id::text");
  });
});
