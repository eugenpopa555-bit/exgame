import { createHash, createHmac } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { etaSeconds, mediaKind, modelFit, needsUpdate, networkAllows, networkTypeKnown, nextToStart, parseCatalog, parsePackage, percent, restoredState, speedOf, storageShare, taskFrom, type DownloadTask } from '@/lib/exai-downloads';
import { listedObjects, presign, readCatalog } from '@/lib/exai-downloads.server';

const sha = 'a'.repeat(64);
const map = { id: 'map-md', kind: 'map', title: { ro: 'Moldova', ru: 'Молдова', en: 'Moldova' }, key: 'maps/md/20261223.pmtiles', bytes: 166593454, sha256: sha, version: '20261223', region: 'Europe' };
const model = { id: 'gemma-2b', kind: 'model', title: 'Gemma 2B', key: 'models/gemma-2b-q4.gguf', bytes: 1_600_000_000, sha256: sha, version: '1', ram_mb: 4096, license: 'Gemma Terms of Use', family: 'Gemma' };
const task = (id: string, state: DownloadTask['state'], updated: number): DownloadTask => ({ ...taskFrom('o'.repeat(64), parsePackage({ ...map, id })!, updated), state });

describe('downloads catalogue', () => {
  it('lists only complete entries whose object really exists with that exact size', () => {
    const objects = new Map([[map.key, map.bytes], [model.key, model.bytes - 1]]);
    expect(parseCatalog({ packages: [map, model, map] }, objects).map((p) => p.id)).toEqual(['map-md']);
    expect(parseCatalog({ packages: [map] }, new Map())).toEqual([]);
    expect(parseCatalog(null, objects)).toEqual([]);
  });
  it('rejects missing checksums, unsafe keys and the catalogue itself as a package', () => {
    expect(parsePackage({ ...map, sha256: 'abc' })).toBeNull();
    expect(parsePackage({ ...map, key: '../secret' })).toBeNull();
    expect(parsePackage({ ...map, key: 'catalog/downloads.json' })).toBeNull();
    expect(parsePackage({ ...map, bytes: 0 })).toBeNull();
    expect(parsePackage({ ...map, kind: 'virus' })).toBeNull();
  });
  it('accepts an AI model only as GGUF with a stated licence and RAM need', () => {
    expect(parsePackage(model)?.ram_mb).toBe(4096);
    expect(parsePackage({ ...model, key: 'models/gemma.bin' })).toBeNull();
    expect(parsePackage({ ...model, license: undefined })).toBeNull();
    expect(parsePackage({ ...model, ram_mb: undefined })).toBeNull();
  });
});
describe('download manager rules', () => {
  it('respects Wi-Fi only where the device reports its network, and never downloads offline', () => {
    expect(networkAllows({ wifiOnly: true, parallel: 2 }, true, 'cellular')).toBe(false);
    expect(networkAllows({ wifiOnly: true, parallel: 2 }, true, 'wifi')).toBe(true);
    expect(networkAllows({ wifiOnly: false, parallel: 2 }, true, 'cellular')).toBe(true);
    expect(networkAllows({ wifiOnly: false, parallel: 2 }, false, 'wifi')).toBe(false);
    expect(networkTypeKnown(undefined)).toBe(false); expect(networkTypeKnown('cellular')).toBe(true);
  });
  it('starts the oldest queued downloads up to the simultaneous limit', () => {
    const tasks = [task('c1', 'queued', 3), task('a1', 'queued', 1), task('b1', 'waiting', 2), task('d1', 'paused', 0), task('e1', 'downloading', 0)];
    expect(nextToStart(tasks, 2).map((t) => t.id)).toEqual(['a1']);
    expect(nextToStart(tasks, 3).map((t) => t.id)).toEqual(['a1', 'b1']);
    expect(nextToStart(tasks, 9).length).toBe(2);
    expect(nextToStart(tasks, 1)).toEqual([]);
  });
  it('resumes interrupted transfers after a restart and keeps the person’s pause', () => {
    expect(restoredState('downloading')).toBe('queued'); expect(restoredState('verifying')).toBe('queued');
    expect(restoredState('paused')).toBe('paused'); expect(restoredState('installed')).toBe('installed');
  });
  it('computes speed, time left and percent from real byte counts', () => {
    expect(speedOf([{ at: 0, done: 0 }, { at: 2000, done: 4_000_000 }])).toBe(2_000_000);
    expect(speedOf([{ at: 0, done: 5 }])).toBe(0);
    expect(etaSeconds(10_000_000, 4_000_000, 2_000_000)).toBe(3); expect(etaSeconds(10, 4, 0)).toBeNull();
    expect(percent(200, 50)).toBe(25); expect(percent(0, 0)).toBe(0);
  });
  it('offers an update only for an installed package whose version or checksum changed', () => {
    const p = parsePackage(map)!; const t = { ...taskFrom('o'.repeat(64), p, 1), state: 'installed' as const };
    expect(needsUpdate(t, p)).toBe(false); expect(needsUpdate(t, { ...p, version: '20270101' })).toBe(true);
    expect(needsUpdate({ ...t, state: 'paused' }, { ...p, version: '2' })).toBe(false); expect(needsUpdate(undefined, p)).toBe(false);
  });
  it('splits storage into maps, models and other files, and never claims an unknown device fits', () => {
    expect(storageShare([{ kind: 'map', bytes: 5 }, { kind: 'route', bytes: 1 }, { kind: 'model', bytes: 7 }, { kind: 'photo', bytes: 2 }, { kind: 'document', bytes: 3 }])).toEqual({ maps: 6, models: 7, files: 5 });
    expect(modelFit(4096, undefined)).toBe('unknown'); expect(modelFit(4096, 2)).toBe('low'); expect(modelFit(4096, 4)).toBe('ok'); expect(modelFit(12288, 8)).toBe('unknown');
    expect(mediaKind('images')).toBe('photo'); expect(mediaKind('pdf')).toBe('document'); expect(mediaKind('archives')).toBe('other');
  });
});
describe('signed storage links', () => {
  afterEach(() => { delete process.env['R2_ACCESS_KEY_ID']; delete process.env['R2_SECRET_ACCESS_KEY']; });
  it('produces a standard SigV4 link that an independent implementation verifies, without the secret in it', async () => {
    const keys = { id: 'AKIDEXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY' }, now = new Date('2026-12-28T07:00:00Z');
    const url = new URL(await presign(keys, 'GET', 'maps/md/20261223.pmtiles', 900, now));
    expect(url.host).toBe('9bb9a9d0190ad86b7f7a3dca7a4d0784.r2.cloudflarestorage.com'); expect(url.pathname).toBe('/exai-maps/maps/md/20261223.pmtiles');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('900'); expect(url.href).not.toContain(keys.secret);
    const signature = url.searchParams.get('X-Amz-Signature'); url.searchParams.delete('X-Amz-Signature');
    const query = [...url.searchParams.entries()].sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
    const request = ['GET', url.pathname, query, `host:${url.host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
    const scope = '20261228/auto/s3/aws4_request', toSign = ['AWS4-HMAC-SHA256', '20261228T070000Z', scope, createHash('sha256').update(request).digest('hex')].join('\n');
    let k: Buffer = createHmac('sha256', `AWS4${keys.secret}`).update('20261228').digest(); for (const part of ['auto', 's3', 'aws4_request']) k = createHmac('sha256', k).update(part).digest();
    expect(signature).toBe(createHmac('sha256', k).update(toSign).digest('hex'));
  });
  it('reads object names and sizes from a bucket listing', () => {
    expect([...listedObjects('<ListBucketResult><Contents><Key>maps/md/a.pmtiles</Key><Size>42</Size></Contents><Contents><Key>catalog/downloads.json</Key><Size>7</Size></Contents></ListBucketResult>')]).toEqual([['maps/md/a.pmtiles', 42], ['catalog/downloads.json', 7]]);
  });
  it('offers nothing and makes no request while the storage keys are missing', async () => { expect(await readCatalog()).toEqual({ configured: false, available: false, packages: [] }); });
});
