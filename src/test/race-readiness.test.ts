import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { raceReadyStatus } from '@/lib/race-room';

const sql = readFileSync('drizzle/migrations/0040_race_ready_and_ceremony.sql', 'utf8');

describe('DEMO pilot readiness', () => {
  it('requires at least two pilots and confirmation from every pilot', () => {
    expect(raceReadyStatus([{ ready_at: null }, { ready_at: null }])).toEqual({ confirmed: 0, total: 2, allReady: false });
    expect(raceReadyStatus([{ ready_at: '2026-11-09T20:00:00Z' }, { ready_at: null }]).allReady).toBe(false);
    expect(raceReadyStatus([{ ready_at: '2026-11-09T20:00:00Z' }, { ready_at: '2026-11-09T20:01:00Z' }])).toEqual({ confirmed: 2, total: 2, allReady: true });
    expect(raceReadyStatus([{ ready_at: '2026-11-09T20:00:00Z' }]).allReady).toBe(false);
  });

  it('enforces readiness in the caller-bound start function, not only in the button', () => {
    expect(sql).toContain("IF confirmed<>n THEN RETURN 'not_ready';");
    expect(sql).toContain("role='player' AND status='accepted'");
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.set_race_ready(uuid,boolean) TO authenticated;');
    expect(sql).toContain('REVOKE EXECUTE ON FUNCTION public.set_race_ready(uuid,boolean) FROM PUBLIC, anon;');
  });

  it('clears confirmations on seat changes, accepted pilots, rematches and departures', () => {
    expect(sql).toContain("IF m.role='player' THEN UPDATE public.race_room_members SET ready_at=NULL WHERE room_id=_room; END IF;");
    expect(sql).toContain('UPDATE public.race_room_members SET finished_at=NULL, ready_at=NULL WHERE room_id=_room;');
    expect(sql).toContain("IF leaving_player THEN UPDATE public.race_room_members SET ready_at=NULL WHERE room_id=_room; END IF;");
  });

  it('reserves presentation time for every car and the marshal before the shared start', () => {
    expect(sql).toContain("starts_at=now()+((n*700+1800)::text||' milliseconds')::interval");
  });
});
