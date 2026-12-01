import { expect, it } from 'vitest';
import { accountRegionOrder } from '@/lib/ff.server';

it('asks the cluster that holds EU/RU/CIS accounts first and keeps their own region as fallback', () => {
  expect(accountRegionOrder('EU', true)).toEqual(['SG', 'EU']);
  expect(accountRegionOrder('ru', true)).toEqual(['SG', 'ru']);
  expect(accountRegionOrder('CIS', true)).toEqual(['SG', 'CIS']);
});

it('keeps other regions first, never asks the same cluster twice, and leaves the legacy provider alone', () => {
  expect(accountRegionOrder('BR', true)).toEqual(['BR', 'SG']);
  expect(accountRegionOrder('SG', true)).toEqual(['SG', null]);
  expect(accountRegionOrder('EU', false)).toEqual(['EU', null]);
});
