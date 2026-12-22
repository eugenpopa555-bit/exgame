import { describe, expect, it } from 'vitest';
import { formatRoomCode, normalizeRoomCode, roomJoinable, roomJoinPath, roomShortPath } from '@/lib/translate-room';

describe('translator connection by code', () => {
  it('accepts only a six-digit code, however it was typed', () => {
    expect(normalizeRoomCode('123456')).toBe('123456');
    expect(normalizeRoomCode(' 123 456 ')).toBe('123456');
    expect(normalizeRoomCode('123-456')).toBe('123456');
    expect(normalizeRoomCode(123456)).toBe('123456');
    for (const bad of ['12345', '1234567', '012345', 'abc123', '', null, undefined, {}]) expect(normalizeRoomCode(bad)).toBeNull();
  });

  it('lets the other person in only until the code runs out', () => {
    const now = Date.parse('2026-12-22T08:00:00Z');
    expect(roomJoinable({ expires_at: '2026-12-22T08:00:01Z' }, now)).toBe(true);
    expect(roomJoinable({ expires_at: '2026-12-22T08:00:00Z' }, now)).toBe(false);
    expect(roomJoinable({ expires_at: 'broken' }, now)).toBe(false);
    expect(roomJoinable(null, now)).toBe(false);
  });

  it('shows the code in two groups and puts it in the address to share', () => {
    expect(formatRoomCode('123456')).toBe('123 456');
    expect(roomJoinPath('123456')).toBe('/cod?c=123456');
    expect(roomJoinPath()).toBe('/cod');
  });

  it('opens the code page at the short address exgame.app/cod only', () => {
    for (const path of ['/cod', '/COD', '/Cod/']) expect(roomShortPath(path)).toBe(true);
    for (const path of ['/code', '/cod/1', '/', '/traducator']) expect(roomShortPath(path)).toBe(false);
  });
});
