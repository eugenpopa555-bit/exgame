import { DRAUGHTS_LEVELS, parseDraughtsLevel, searchDraughtsBot } from '@/lib/draughts-bot';
import type { DraughtsState } from '@/lib/draughts-rules';

self.onmessage = (event: MessageEvent<{ state: DraughtsState; level?: unknown }>) => {
  try { self.postMessage({ ok: true, result: searchDraughtsBot(event.data.state, DRAUGHTS_LEVELS[parseDraughtsLevel(event.data.level)]) }); }
  catch { self.postMessage({ ok: false }); }
};