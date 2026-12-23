/**
 * Trips in an EX AI answer. The answer names a destination on a `🗺 **Destination**` line (or
 * `🗺 **Start → Destination**`); the app draws a card that opens a real map with the person's place,
 * the destination, the road between them and how far and how long it is.
 */
export type AiTrip = { from: string | null; to: string };
export type MapPoint = { lat: number; lng: number; label: string };
export type TripRoad = { meters: number; seconds: number; line: string };
export type TripResult = { from: MapPoint; to: MapPoint; straight: number; drive: TripRoad | null; walkSeconds: number | null };

export const MAP_PLACE_MAX = 120;
export const MAP_MAX = 2;
/** Trips looked up per account and day, and for all accounts together; I chose these, the owner was not asked. */
export const MAP_DAILY = 20;
export const MAP_TOTAL_DAILY = 300;
/** Walking time is asked only for short trips. */
export const MAP_WALK_METERS = 15_000;

const TRIP = /^[ \t]*🗺\uFE0F?[ \t]*\*\*([^*\n]{2,260})\*\*[ \t]*$/gmu;
const place = (text: string) => text.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAP_PLACE_MAX);

/** The trips an answer shows with its 🗺 lines, at most two. */
export function aiTrips(body: string): AiTrip[] {
  const found: AiTrip[] = [];
  if (!body.includes('🗺')) return found;
  for (const hit of body.matchAll(TRIP)) {
    const parts = (hit[1] ?? '').split(/\s*(?:→|->|=>|—>)\s*/);
    const to = place(parts.at(-1) ?? '');
    const from = parts.length > 1 ? place(parts[0] ?? '') : '';
    if (to.length < 2 || found.some((old) => old.to.toLowerCase() === to.toLowerCase())) continue;
    found.push({ from: from.length >= 2 ? from : null, to });
    if (found.length >= MAP_MAX) break;
  }
  return found;
}
/** The answer without its trip lines, which the app draws as cards instead. */
export const mapShownBody = (body: string): string => (body.includes('🗺') ? body.replace(TRIP, '').replace(/\n{3,}/g, '\n\n').trim() : body);

/** The road line Google returns as packed text, as [latitude, longitude] pairs. */
export function decodeLine(text: string, max = 6000): [number, number][] {
  const points: [number, number][] = [];
  let at = 0, lat = 0, lng = 0;
  const next = () => {
    let shift = 0, value = 0, byte = 0;
    do { byte = text.charCodeAt(at++) - 63; value |= (byte & 31) << shift; shift += 5; } while (byte >= 32 && at < text.length + 1);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  while (at < text.length && points.length < max) {
    lat += next(); lng += next();
    const pair: [number, number] = [lat / 1e5, lng / 1e5];
    if (!Number.isFinite(pair[0]) || !Number.isFinite(pair[1]) || Math.abs(pair[0]) > 90 || Math.abs(pair[1]) > 180) break;
    points.push(pair);
  }
  return points;
}

/** The distance between two places in a straight line over the globe, in metres. */
export function straightMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** A distance as people read it: metres below one kilometre, one decimal up to 100 km, whole kilometres above. */
export function tripDistance(meters: number): string {
  if (meters < 1000) return `${Math.max(1, Math.round(meters / 10) * 10)} m`;
  const km = meters / 1000;
  return `${km < 100 ? (Math.round(km * 10) / 10).toString().replace('.', ',') : Math.round(km).toLocaleString('ro-RO').replace(/\./g, ' ')} km`;
}

/** A length of time as days, hours and minutes, with the unit words of the page language. */
export function tripTime(seconds: number, units: { day: (count: number) => string; hour: string; minute: string }): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60), rest = minutes % 60;
  if (days) return `${days} ${units.day(days)}${hours ? ` ${hours} ${units.hour}` : ''}`;
  if (hours) return `${hours} ${units.hour}${rest ? ` ${rest} ${units.minute}` : ''}`;
  return `${rest} ${units.minute}`;
}

/** The same trip in Google Maps, where the person can start navigation. */
export const mapsLink = (from: { lat: number; lng: number }, to: { lat: number; lng: number }): string =>
  `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}`;

/** Validates a route response; an empty route list means no route, malformed data means unavailable. */
export function tripRoad(value: unknown): TripRoad | null {
  if (!value || typeof value !== 'object' || 'error' in value) throw new Error('Route service unavailable');
  // Google's proto3 JSON omits the empty routes array when no route exists.
  if (!('routes' in value)) return null;
  if (!Array.isArray(value.routes)) throw new Error('Invalid routes');
  const first: unknown = value.routes[0];
  if (first === undefined) return null;
  if (!first || typeof first !== 'object' || !('duration' in first) || typeof first.duration !== 'string' || !/^\d+(?:\.\d+)?s$/.test(first.duration)) throw new Error('Invalid route duration');
  const seconds = Number.parseFloat(first.duration);
  const meters = 'distanceMeters' in first ? first.distanceMeters : 0;
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0 || !Number.isFinite(seconds)) throw new Error('Invalid route distance');
  const polyline = 'polyline' in first ? first.polyline : null;
  if (!polyline || typeof polyline !== 'object' || !('encodedPolyline' in polyline) || typeof polyline.encodedPolyline !== 'string' || !polyline.encodedPolyline || polyline.encodedPolyline.length > 120_000) throw new Error('Invalid route geometry');
  return { meters, seconds, line: polyline.encodedPolyline };
}
