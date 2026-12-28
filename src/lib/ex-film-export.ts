/** Private signed sources only; no media is uploaded to a processing service. */
export const FILM_EXPORT_MAX = 96 * 1024 * 1024;
export class FilmExportError extends Error {
  constructor(public code: 'size' | 'source' | 'incompatible') { super(code); }
}
export const filmExportName = (title: string, extension: string) => `${title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().slice(0, 80) || 'EX AI film'}.${extension}`;
export const canExportFilm = (state: string, done: number, total: number, urls: number) => state === 'completed' && total > 0 && done === total && urls === total;

/** Read with a hard budget even when the server omits Content-Length. */
export async function exportClip(url: string, signal: AbortSignal, budget = FILM_EXPORT_MAX): Promise<Blob> {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new FilmExportError('source');
  if (Number(response.headers.get('content-length')) > budget) { await response.body.cancel(); throw new FilmExportError('size'); }
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = []; let size = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const next = await reader.read(); if (next.done) break;
      size += next.value.byteLength;
      if (size > budget) throw new FilmExportError('size');
      chunks.push(new Uint8Array(next.value));
    }
  } catch (error) { await reader.cancel().catch(() => undefined); throw error; }
  if (!size) throw new FilmExportError('source');
  const type = response.headers.get('content-type')?.split(';')[0] ?? '';
  if (type && !type.startsWith('video/') && type !== 'application/octet-stream') throw new FilmExportError('source');
  return new Blob(chunks, { type: type.startsWith('video/') ? type : 'video/mp4' });
}

const configKey = (config: VideoDecoderConfig | AudioDecoderConfig | null) => {
  if (!config) return '';
  const description = config.description;
  const bytes = description ? ArrayBuffer.isView(description) ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength) : new Uint8Array(description) : new Uint8Array();
  return JSON.stringify({ ...config, description: Array.from(bytes) });
};

/** Remux compatible packets without re-encoding. Incompatible sources must remain separate. */
export async function mergeFilm(urls: string[], signal: AbortSignal, progress: (done: number) => void): Promise<Blob> {
  if (!urls.length || urls.length > 60) throw new FilmExportError('source');
  const { Input, BlobSource, ALL_FORMATS, Output, Mp4OutputFormat, BufferTarget, EncodedVideoPacketSource, EncodedAudioPacketSource, EncodedPacketSink } = await import('mediabunny');
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  let videoSource: InstanceType<typeof EncodedVideoPacketSource> | null = null;
  let audioSource: InstanceType<typeof EncodedAudioPacketSource> | null = null;
  let videoKey = '', audioKey = '', rotation = 0, offset = 0, size = 0;
  try {
    for (const [index, url] of urls.entries()) {
      signal.throwIfAborted();
      const blob = await exportClip(url, signal, FILM_EXPORT_MAX - size); size += blob.size;
      const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
      try {
        const video = await input.getPrimaryVideoTrack(), audio = await input.getPrimaryAudioTrack();
        const vc = await video?.getCodec(), ac = await audio?.getCodec();
        const vd = await video?.getDecoderConfig() ?? null, ad = await audio?.getDecoderConfig() ?? null;
        const vr = await video?.getRotation() ?? 0;
        if (!video || !vc || !vd || (audio && (!ac || !ad))) throw new FilmExportError('incompatible');
        if (!index) {
          videoKey = configKey(vd); audioKey = configKey(ad); rotation = vr;
          videoSource = new EncodedVideoPacketSource(vc); output.addVideoTrack(videoSource, { rotation: vr });
          if (audio && ac) { audioSource = new EncodedAudioPacketSource(ac); output.addAudioTrack(audioSource); }
          await output.start();
        } else if (configKey(vd) !== videoKey || configKey(ad) !== audioKey || vr !== rotation) throw new FilmExportError('incompatible');
        const origin = Math.min(await video.getFirstTimestamp(), audio ? await audio.getFirstTimestamp() : Infinity);
        const end = Math.max(await video.computeDuration(), audio ? await audio.computeDuration() : 0);
        if (!Number.isFinite(end - origin) || end <= origin) throw new FilmExportError('source');
        const vout = videoSource!, aout = audioSource;
        // Feed both tracks together to respect muxer backpressure and preserve sound.
        await Promise.all([
          (async () => { let first = true; for await (const packet of new EncodedPacketSink(video).packets()) { signal.throwIfAborted(); if (first && packet.type !== 'key') throw new FilmExportError('incompatible'); await vout.add(packet.clone({ timestamp: packet.timestamp - origin + offset }), first ? { decoderConfig: vd } : undefined); first = false; } })(),
          (async () => { if (audio && aout && ad) { let first = true; for await (const packet of new EncodedPacketSink(audio).packets()) { signal.throwIfAborted(); await aout.add(packet.clone({ timestamp: packet.timestamp - origin + offset }), first ? { decoderConfig: ad } : undefined); first = false; } } })(),
        ]);
        offset += end - origin;
        progress(index + 1);
      } finally { input.dispose(); }
    }
    signal.throwIfAborted();
    await output.finalize();
    if (!output.target.buffer?.byteLength) throw new FilmExportError('source');
    return new Blob([output.target.buffer], { type: 'video/mp4' });
  } catch (error) { await output.cancel().catch(() => undefined); throw error; }
}

/** Keep the exact original sequences, uniquely named in playback order. */
export async function archiveFilm(urls: string[], signal: AbortSignal, progress: (done: number) => void): Promise<Blob> {
  if (!urls.length || urls.length > 60) throw new FilmExportError('source');
  const { zipSync } = await import('fflate');
  const files: Record<string, Uint8Array> = {}; let size = 0;
  for (const [index, url] of urls.entries()) {
    const blob = await exportClip(url, signal, FILM_EXPORT_MAX - size); size += blob.size;
    files[`${String(index + 1).padStart(3, '0')}.${blob.type === 'video/webm' ? 'webm' : 'mp4'}`] = new Uint8Array(await blob.arrayBuffer());
    progress(index + 1);
  }
  signal.throwIfAborted();
  return new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' });
}

/** Called by a fresh Save tap after preparation, retaining iPhone share-sheet activation. */
export async function deliverVideo(blob: Blob, name: string): Promise<void> {
  if (window.__exaiOfflineSend) {
    const { mediaBytes, offline } = await import('./exai-offline');
    await offline({ op: 'share', file: await mediaBytes(blob, name) }); return;
  }
  if (navigator.userAgent.includes('EXAIApp')) throw new Error('native');
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; }
    catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
