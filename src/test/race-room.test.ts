import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nextRaceUnread, shouldShowRace } from '@/lib/race-room';

const sql = readFileSync('drizzle/migrations/0036_race_room_chat.sql', 'utf8');
const privileges = readFileSync('drizzle/migrations/0037_lock_race_message_privileges.sql', 'utf8');

describe('DEMO race room', () => {
  it('shows a new-message circle only for another author while chat is closed', () => {
    expect(nextRaceUnread(0, false, false)).toBe(1);
    expect(nextRaceUnread(2, false, false)).toBe(3);
    expect(nextRaceUnread(2, true, false)).toBe(2);
    expect(nextRaceUnread(2, false, true)).toBe(2);
  });

  it('lets every participant return to the lobby without restarting a running race', () => {
    expect(shouldShowRace('racing', false)).toBe(true);
    expect(shouldShowRace('racing', true)).toBe(false);
    expect(shouldShowRace('finished', false)).toBe(false);
  });

  it('allows chat reads and writes only for accepted room members', () => {
    expect(sql).toContain("m.user_id=_user AND m.status='accepted'");
    expect(sql).toContain('FOR SELECT TO authenticated USING (public.can_chat_race(room_id, auth.uid()))');
    expect(sql).toContain('IF clean=\'\' OR char_length(clean)>1000 OR NOT public.can_chat_race(_room,me) THEN RETURN \'invalid\';');
    expect(sql).not.toMatch(/GRANT INSERT ON public\.race_messages TO authenticated/);
    expect(privileges).toContain('REVOKE ALL ON public.race_messages FROM anon');
    expect(privileges).toContain('REVOKE INSERT, UPDATE, DELETE ON public.race_messages FROM authenticated');
  });

  it('stores the server-verified profile nickname instead of a client-supplied author', () => {
    expect(sql).toContain('VALUES (_room,me,p.ff_nickname,clean)');
    expect(sql).toContain('FROM public.profiles WHERE id=me AND NOT banned');
  });
});
