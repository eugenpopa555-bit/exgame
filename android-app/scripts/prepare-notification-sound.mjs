import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// Android notification sounds must be bundled in res/raw, not streamed at delivery.
const asset = JSON.parse(await readFile(new URL('../assets/exgame_notification.wav.asset.json', import.meta.url), 'utf8'));
const response = await fetch(new URL(asset.url, 'https://exgame.app'), { signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error(`Notification sound download failed: ${response.status}`);
const sound = Buffer.from(await response.arrayBuffer());
const hash = createHash('sha256').update(sound).digest('hex');
if (hash !== '3d953e1a34e8c5672b38ad510eb8827ba6a3df58c3d961c194bfdfa3e46fd47f') {
  throw new Error('Notification sound integrity check failed; APK preparation stopped.');
}
const directory = new URL('../android/app/src/main/res/raw/', import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(new URL('exgame_notification.wav', directory), sound);
console.log('Verified notification sound ready for Android.');
const callAsset = JSON.parse(await readFile(new URL('../assets/call-incoming.mp3.asset.json', import.meta.url), 'utf8'));
const callResponse = await fetch(new URL(callAsset.url, 'https://exgame.app'), { signal: AbortSignal.timeout(30000) });
if (!callResponse.ok) throw new Error('Incoming call sound unavailable; preparation stopped.');
const callSound = Buffer.from(await callResponse.arrayBuffer());
if (createHash('sha256').update(callSound).digest('hex') !== '7e0c9e6ee1d4ae6d62cb855cc296d8af22f63ad96d81d84e65eacff5a328fe63') throw new Error('Incoming call sound integrity check failed.');
await writeFile(new URL('exgame_call.mp3', directory), callSound);
console.log('Verified supplied incoming call sound ready for Android.');
