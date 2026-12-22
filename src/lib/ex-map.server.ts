import { cached, keep } from './ex-live.server';
import { MAP_WALK_METERS, straightMeters, type MapPoint, type TripResult, type TripRoad } from './ex-map';

const MAPS = 'https://connector-gateway.lovable.dev/google_maps';

async function maps(path: string, init: { method?: 'POST'; body?: unknown; mask?: string } = {}): Promise<unknown | null> {
  const appKey = process.env['LOVABLE_API_KEY'];
  const connectionKey = process.env['GOOGLE_MAPS_API_KEY'];
  if (!appKey || !connectionKey) { console.error('Maps: connector credentials are missing'); return null; }
  try {
    const response = await fetch(`${MAPS}${path}`, {
      method: init.method ?? 'GET', signal: AbortSignal.timeout(14000),
      headers: { Authorization: `Bearer ${appKey}`, 'X-Connection-Api-Key': connectionKey, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.mask ? { 'X-Goog-FieldMask': init.mask } : {}) },
      ...(init.body ? { body: JSON.stringify(init.body) } : {}),
    });
    if (!response.ok) { console.error(`Maps request failed [${response.status}]: ${(await response.text()).slice(0, 400)}`); return null; }
    return await response.json();
  } catch (error) { console.error('Maps unreachable', error instanceof Error ? error.message : ''); return null; }
}

/** A place name or address as a point on the map. `null`: not found; 'unavailable': the service did not answer. */
export async function findPlace(text: string, lang: string): Promise<MapPoint | null | 'unavailable'> {
  const key = `geo:${lang}:${text.toLowerCase()}`;
  const old = await cached<MapPoint>(key);
  if (old) return old;
  const reply = await maps(`/maps/api/geocode/json?${new URLSearchParams({ address: text, language: lang })}`) as { status?: string; results?: { formatted_address?: unknown; geometry?: { location?: { lat?: unknown; lng?: unknown } } }[] } | null;
  if (!reply || (reply.status !== 'OK' && reply.status !== 'ZERO_RESULTS')) { if (reply) console.error(`Maps geocoding answered ${String(reply.status)}`); return 'unavailable'; }
  const first = reply.results?.[0];
  const lat = first?.geometry?.location?.lat, lng = first?.geometry?.location?.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  const point: MapPoint = { lat, lng, label: typeof first?.formatted_address === 'string' ? first.formatted_address.slice(0, 160) : text };
  // Google allows keeping coordinates for at most 30 days.
  await keep(key, point, 29);
  return point;
}

async function road(from: MapPoint, to: MapPoint, mode: 'DRIVE' | 'WALK'): Promise<TripRoad | null> {
  const end = (point: MapPoint) => ({ location: { latLng: { latitude: point.lat, longitude: point.lng } } });
  const reply = await maps('/routes/directions/v2:computeRoutes', {
    method: 'POST', mask: 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
    body: { origin: end(from), destination: end(to), travelMode: mode, polylineQuality: 'OVERVIEW', ...(mode === 'DRIVE' ? { routingPreference: 'TRAFFIC_UNAWARE' } : {}) },
  }) as { routes?: { distanceMeters?: unknown; duration?: unknown; polyline?: { encodedPolyline?: unknown } }[] } | null;
  const first = reply?.routes?.[0];
  if (!first) return null;
  const seconds = typeof first.duration === 'string' ? Number.parseFloat(first.duration) : Number.NaN;
  const line = first.polyline?.encodedPolyline;
  if (!Number.isFinite(seconds) || typeof line !== 'string' || !line) return null;
  // An omitted distance means zero in Google's answers.
  return { meters: typeof first.distanceMeters === 'number' ? first.distanceMeters : 0, seconds, line: line.slice(0, 120_000) };
}

/** The trip between two points: the straight distance always, the road by car when one exists, walking time for short trips. */
export async function findTrip(from: MapPoint, to: MapPoint): Promise<TripResult> {
  const straight = straightMeters(from, to);
  const drive = await road(from, to, 'DRIVE');
  const walk = straight <= MAP_WALK_METERS ? await road(from, to, 'WALK') : null;
  return { from, to, straight, drive, walkSeconds: walk ? walk.seconds : null };
}
