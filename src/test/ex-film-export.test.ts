import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { archiveFilm, canExportFilm, exportClip, FILM_EXPORT_MAX, filmExportName, mergeFilm } from '@/lib/ex-film-export';
import { unzipSync } from 'fflate';
beforeEach(() => vi.stubGlobal('Blob', NodeBlob));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe('Private video downloads', () => {
  it('offers the whole film only when every sequence is completed and available', () => {
    expect(canExportFilm('completed', 60, 60, 60)).toBe(true);
    expect(canExportFilm('running', 59, 60, 59)).toBe(false);
    expect(canExportFilm('stopped', 60, 60, 60)).toBe(false);
    expect(canExportFilm('completed', 60, 60, 59)).toBe(false);
    expect(canExportFilm('completed', 0, 0, 0)).toBe(false);
  });
  it('creates a safe real filename without changing the title language', () => {
    expect(filmExportName('Dragon: /Vulpe? *', 'mp4')).toBe('Dragon Vulpe.mp4');
    expect(filmExportName('', 'zip')).toBe('EX AI film.zip');
    expect(filmExportName('Дракон', 'mp4')).toBe('Дракон.mp4');
  });
  it('reads the real bytes of a completed clip', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'video/mp4' } }));
    const signal = new AbortController().signal, file = await exportClip('https://private.test/clip', signal);
    expect(file.type).toBe('video/mp4'); expect(Array.from(new Uint8Array(await file.arrayBuffer()))).toEqual([1, 2, 3]);
    expect(fetch).toHaveBeenCalledWith('https://private.test/clip', { signal });
  });
  it('rejects an unavailable or empty clip rather than saving an error page', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('Unauthorized', { status: 401 })).mockResolvedValueOnce(new Response('')).mockResolvedValueOnce(new Response('<html>login</html>', { headers: { 'content-type': 'text/html' } }));
    for (let i = 0; i < 3; i++) await expect(exportClip('private', new AbortController().signal)).rejects.toMatchObject({ code: 'source' });
  });
  it('enforces memory bounds with and without Content-Length', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('x', { headers: { 'content-length': String(FILM_EXPORT_MAX + 1) } })).mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3])));
    await expect(exportClip('private', new AbortController().signal)).rejects.toMatchObject({ code: 'size' });
    await expect(exportClip('private', new AbortController().signal, 2)).rejects.toMatchObject({ code: 'size' });
  });
  it('keeps all original sequences in a ZIP in their exact order, without overwriting names', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'video/mp4' } })).mockResolvedValueOnce(new Response(new Uint8Array([3, 4]), { headers: { 'content-type': 'video/webm' } }));
    const progress = vi.fn(), file = await archiveFilm(['a', 'b'], new AbortController().signal, progress);
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
    expect(file.type).toBe('application/zip'); expect(Object.keys(entries)).toEqual(['001.mp4', '002.webm']);
    expect(Array.from(entries['001.mp4']!)).toEqual([1, 2]); expect(Array.from(entries['002.webm']!)).toEqual([3, 4]);
    expect(progress.mock.calls).toEqual([[1], [2]]);
  });
  it('does not publish a partial archive after a failed source', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('good', { headers: { 'content-type': 'video/mp4' } })).mockResolvedValueOnce(new Response('expired', { status: 403 }));
    await expect(archiveFilm(['a', 'b'], new AbortController().signal, () => {})).rejects.toMatchObject({ code: 'source' });
  });
  it('honours cancellation and rejects an empty film', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('video'));
    const abort = new AbortController(); abort.abort();
    await expect(exportClip('private', abort.signal)).rejects.toMatchObject({ name: 'AbortError' });
    await expect(mergeFilm([], new AbortController().signal, () => {})).rejects.toMatchObject({ code: 'source' });
  });
});