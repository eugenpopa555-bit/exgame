import { describe, expect, it } from 'vitest';
import { aiTrips, decodeLine, mapShownBody, mapsLink, straightMeters, tripDistance, tripTime, tripRoad } from '@/lib/ex-map';

const UNITS = { day: (count: number) => (count === 1 ? 'zi' : 'zile'), hour: 'h', minute: 'min' };

describe('trips shown on the map', () => {
  it('finds the destination and an optional start, and hides the line from the text', () => {
    const body = 'Sigur!\n\n🗺 **Paris, Franța**\n\nDrum bun!';
    expect(aiTrips(body)).toEqual([{ from: null, to: 'Paris, Franța' }]);
    expect(mapShownBody(body)).toBe('Sigur!\n\nDrum bun!');
    expect(aiTrips('🗺 **Chișinău → Iași, România**')).toEqual([{ from: 'Chișinău', to: 'Iași, România' }]);
    expect(aiTrips('🗺 **Cluj -> Brașov**')).toEqual([{ from: 'Cluj', to: 'Brașov' }]);
  });
  it('shows each destination once and at most two', () => {
    expect(aiTrips('🗺 **Roma**\n🗺 **roma**\n🗺 **Milano**\n🗺 **Viena**')).toEqual([{ from: null, to: 'Roma' }, { from: null, to: 'Milano' }]);
    expect(aiTrips('Harta 🗺 este frumoasă')).toEqual([]);
  });
  it('unpacks the road line Google returns', () => {
    expect(decodeLine('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
    expect(decodeLine('')).toEqual([]);
  });
  it('measures the straight distance between two places', () => {
    const km = straightMeters({ lat: 47.0105, lng: 28.8638 }, { lat: 44.4268, lng: 26.1025 }) / 1000;
    expect(km).toBeGreaterThan(350);
    expect(km).toBeLessThan(365);
    expect(straightMeters({ lat: 1, lng: 1 }, { lat: 1, lng: 1 })).toBe(0);
  });
  it('writes distances and times the way people read them', () => {
    expect(tripDistance(840)).toBe('840 m');
    expect(tripDistance(12_340)).toBe('12,3 km');
    expect(tripDistance(1_240_600)).toMatch(/^1\s?241 km$/);
    expect(tripTime(50 * 60, UNITS)).toBe('50 min');
    expect(tripTime(2 * 3600 + 15 * 60, UNITS)).toBe('2 h 15 min');
    expect(tripTime(26 * 3600, UNITS)).toBe('1 zi 2 h');
  });
  it('links the same trip in Google Maps', () => {
    expect(mapsLink({ lat: 47, lng: 28.5 }, { lat: 48.85, lng: 2.35 })).toBe('https://www.google.com/maps/dir/?api=1&origin=47,28.5&destination=48.85,2.35');
  });
});

describe('real route results', () => {
  it('keeps fractional travel time and a missing zero distance', () => {
    expect(tripRoad({ routes: [{ duration: '12.5s', polyline: { encodedPolyline: 'abc' } }] })).toEqual({ meters: 0, seconds: 12.5, line: 'abc' });
  });
  it('distinguishes no route from an unavailable service', () => {
    expect(tripRoad({ routes: [] })).toBeNull();
    expect(tripRoad({})).toBeNull();
    expect(() => tripRoad(null)).toThrow();
    expect(() => tripRoad({ error: 'unavailable' })).toThrow();
  });
  it('does not invent time, distance or geometry from a damaged answer', () => {
    const good = { duration: '10s', distanceMeters: 5, polyline: { encodedPolyline: 'abc' } };
    expect(() => tripRoad({ routes: [{ ...good, duration: 'unknown' }] })).toThrow();
    expect(() => tripRoad({ routes: [{ ...good, distanceMeters: -5 }] })).toThrow();
    expect(() => tripRoad({ routes: [{ ...good, polyline: {} }] })).toThrow();
  });
});
