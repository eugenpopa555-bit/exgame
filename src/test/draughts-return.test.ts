import { describe, expect, it } from 'vitest';
import { bubblePixels, bubblePosition, parseBubblePosition, resumableDraughtsRoom, type RoomMembership } from '@/lib/draughts-return';

const row = (id: string, status = 'waiting', membership = 'accepted', role = 'white'): RoomMembership => ({
  room_id: id, role, status: membership, draughts_rooms: { id, status },
});

describe('return to the existing draughts room', () => {
  it('resumes the already-created waiting room', () => {
    expect(resumableDraughtsRoom([row('existing-room')])?.room_id).toBe('existing-room');
  });
  it('resumes an in-progress match without replacing its room', () => {
    expect(resumableDraughtsRoom([row('playing-room', 'playing')])?.room_id).toBe('playing-room');
  });
  it('does not return a room the player explicitly left', () => {
    expect(resumableDraughtsRoom([row('left-room', 'waiting', 'left')])).toBeNull();
  });
  it('does not reopen a closed room', () => {
    expect(resumableDraughtsRoom([row('closed-room', 'closed')])).toBeNull();
  });
  it('does not reopen a completed match', () => {
    expect(resumableDraughtsRoom([row('finished-room', 'finished')])).toBeNull();
  });
  it('does not treat an invitation as a joined room', () => {
    expect(resumableDraughtsRoom([row('invited-room', 'waiting', 'invited', 'spectator')])).toBeNull();
  });
  it('prefers the player seat over a spectator room', () => {
    expect(resumableDraughtsRoom([row('spectating', 'playing', 'accepted', 'spectator'), row('own-room')])?.room_id).toBe('own-room');
  });
  it('ignores inaccessible or inconsistent room projections', () => {
    expect(resumableDraughtsRoom([{ ...row('private'), draughts_rooms: null }, { ...row('wrong'), draughts_rooms: { id: 'other', status: 'waiting' } }])).toBeNull();
  });
});

describe('movable return button', () => {
  it('saves the chosen location and reads it back', () => {
    const position = bubblePosition(212, 312, 430, 932);
    expect(bubblePixels(parseBubblePosition(JSON.stringify(position)) ?? { x: 0, y: 0 }, 430, 932)).toEqual({ x: 212, y: 312 });
  });
  it('keeps the entire 64-pixel button inside a rotated screen', () => {
    const position = bubblePosition(900, 900, 430, 932);
    expect(bubblePixels(position, 844, 390)).toEqual({ x: 768, y: 314 });
  });
  it('clamps dragging past the upper-left edge', () => {
    expect(bubblePixels(bubblePosition(-100, -100, 430, 332), 430, 332)).toEqual({ x: 12, y: 12 });
  });
  it('rejects malformed saved locations', () => {
    expect(parseBubblePosition('{"x":"10","y":0}')).toBeNull();
    expect(parseBubblePosition('broken')).toBeNull();
  });
});