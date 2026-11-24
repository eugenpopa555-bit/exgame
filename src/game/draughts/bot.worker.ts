import { searchDraughtsBot } from '@/lib/draughts-bot';
import type { DraughtsState } from '@/lib/draughts-rules';

self.onmessage = (event: MessageEvent<{ state: DraughtsState }>) => {
  try { self.postMessage({ ok: true, result: searchDraughtsBot(event.data.state) }); }
  catch { self.postMessage({ ok: false }); }
};