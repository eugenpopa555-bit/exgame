import { describe, expect, it } from 'vitest';
import {
  COUNTDOWN_SECONDS,
  CROWNS_FOR_VOUCHER,
  PIANO_SONGS,
  crownsForScore,
  isWeeklyVoucherWon,
  nextSongIndex,
  speedForProgress,
  trophiesForScore,
} from '@/game/piano-tiles/songs';

describe('EX Piano Tiles rules', () => {
  it('replaces crowns with trophies only after three full passes, then grants a trophy each additional pass', () => {
    expect(trophiesForScore(119, 40)).toBe(0);
    expect(trophiesForScore(120, 40)).toBe(0);
    expect(trophiesForScore(160, 40)).toBe(1);
    expect(trophiesForScore(200, 40)).toBe(2);
    expect(crownsForScore(200, 40)).toBe(3);
  });
  it('continues accelerating after three crowns and with each trophy', () => {
    expect(speedForProgress(2.7, 120, 40)).toBe(6.345);
    expect(speedForProgress(2.7, 160, 40)).toBe(7.56);
    expect(speedForProgress(2.7, 200, 40)).toBe(8.775);
  });
  it('awards 1, 2, and 3 crowns after each full song pass and grants the weekly voucher at 3 crowns', () => {
    const len = PIANO_SONGS[0]?.notes.length ?? 0;
    expect(crownsForScore(0, len)).toBe(0);
    expect(crownsForScore(len - 1, len)).toBe(0);
    expect(crownsForScore(len, len)).toBe(1);
    expect(crownsForScore(len * 2, len)).toBe(2);
    expect(isWeeklyVoucherWon(len * 2, len)).toBe(false);
    expect(crownsForScore(len * CROWNS_FOR_VOUCHER, len)).toBe(3);
    expect(isWeeklyVoucherWon(len * CROWNS_FOR_VOUCHER, len)).toBe(true);
  });

  it('increases falling speed across laps up to max speed on crown 3', () => {
    const song = PIANO_SONGS[0];
    if (!song) throw new Error('Missing first song');
    const len = song.notes.length;
    const startSpeed = speedForProgress(song.baseSpeed, 0, len);
    const lap2Speed = speedForProgress(song.baseSpeed, len, len);
    const lap3Speed = speedForProgress(song.baseSpeed, len * 2, len);
    expect(lap2Speed).toBeGreaterThan(startSpeed);
    expect(lap3Speed).toBeGreaterThan(lap2Speed);
    expect(startSpeed).toBe(2.7);
    expect(lap2Speed).toBe(3.915);
    expect(lap3Speed).toBe(5.13);
    expect(speedForProgress(song.baseSpeed, len * 3, len)).toBe(6.345);
  });

  it('advances to progressively harder songs when choosing another song', () => {
    expect(nextSongIndex(0)).toBe(1);
    expect(PIANO_SONGS[1]?.baseSpeed).toBeGreaterThan(PIANO_SONGS[0]?.baseSpeed ?? 0);
    expect(PIANO_SONGS[PIANO_SONGS.length - 1]?.baseSpeed).toBeGreaterThan(PIANO_SONGS[0]?.baseSpeed ?? 0);
    expect(nextSongIndex(PIANO_SONGS.length - 1)).toBe(0);
  });

  it('includes modern bass tracks with basslines and a 3-second countdown', () => {
    expect(COUNTDOWN_SECONDS).toBe(3);
    const modernTracks = PIANO_SONGS.filter((s) => s.style !== 'classical');
    expect(modernTracks.length).toBeGreaterThanOrEqual(6);
    for (const track of modernTracks) {
      expect(track.bassNotes?.length).toBe(track.notes.length);
    }
  });
});