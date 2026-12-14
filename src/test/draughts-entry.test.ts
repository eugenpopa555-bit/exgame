import { expect, it } from 'vitest';
import { draughtsEntryMode } from '@/lib/draughts-entry';
it('allows DEMO before entering the free two-player lobby', () => {
  expect(draughtsEntryMode('demo')).toBe('demo');
});
it('does not authorize diamond stakes through an entry selection', () => {
  expect(draughtsEntryMode('diamonds')).toBe(null);
});
it('requires a choice before opening the lobby', () => {
  expect(draughtsEntryMode(undefined)).toBe(null);
});
it('offers a coin game but still never diamonds', () => {
  expect(draughtsEntryMode('coins')).toBe('coins');
  expect(draughtsEntryMode('diamante')).toBe(null);
});
