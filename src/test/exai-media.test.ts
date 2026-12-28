import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ownsPath } from '@/lib/ex-ai';
import { mediaCategory, mediaFilter, mediaFolder, type MediaFile } from '@/lib/exai-media';
import { mediaUploadKind } from '@/lib/exai-media-upload';
import { localOffline, type OfflineEntry } from '@/lib/exai-offline';
import { localMediaFile } from '@/lib/exai-media-local';
import { officePreview } from '@/lib/exai-office';
import { zipSync, strToU8 } from 'fflate';
const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222';
const owner = 'a'.repeat(64);
const file: MediaFile = { id: a, name: 'Vacanță.mp4', path: `${a}/film.mp4`, mime: 'video/mp4', size_bytes: 100, category: 'videos', favorite: false, chat_id: null, created_at: '2026-12-28T00:00:00Z' };
describe('personal media rules', () => {
  it('isolates every type category, favorite and offline subset', () => { expect(mediaFilter(file,'videos','VACANȚĂ')).toBe(true); expect(mediaFilter(file,'images','')).toBe(false); expect(mediaFilter(file,'favorites','')).toBe(false); expect(mediaFilter({...file,favorite:true},'favorites','')).toBe(true); expect(mediaFilter(file,'offline','',new Set([a]))).toBe(true); expect(mediaFilter(file,'offline','',new Set([b]))).toBe(false); });
  it.each([['image/png','images'],['video/mp4','videos'],['application/pdf','pdf'],['audio/mpeg','audio'],['application/vnd.openxmlformats-officedocument.wordprocessingml.document','documents'],['text/plain','documents'],['application/octet-stream','other']])('puts %s exclusively in %s', (mime, expected) => expect(mediaCategory(mime)).toBe(expected));
  it('preserves legacy paths and allows only explicitly scoped new folders', () => { expect(ownsPath(a,`${a}/photo.png`)).toBe(true); expect(ownsPath(a,mediaFolder(a,'image/png','photo.png'))).toBe(true); for(const p of [`users/${b}/images/photo.png`,`users/${a}/images/../photo.png`,`users/${a}/bad/photo.png`,`${a}/sub/photo.png`,`users/${a}/images/photo.svg.html`]) expect(ownsPath(a,p)).toBe(false); });
  it('judges photos, PDF, Office, video and music by bytes; HTML remains inert download', () => { expect(mediaUploadKind(new Uint8Array([255,216,255]),'fake.pdf').mime).toBe('image/jpeg'); expect(mediaUploadKind(strToU8('%PDF-1.7'),'book.pdf').mime).toBe('application/pdf'); expect(mediaUploadKind(strToU8('0000ftypisom'),'clip.mp4').mime).toBe('video/mp4'); expect(mediaUploadKind(strToU8('ID3 song'),'song.mp3').mime).toBe('audio/mpeg'); expect(mediaUploadKind(strToU8('<script>alert(1)</script>'),'page.html').mime).toBe('application/octet-stream'); expect(mediaUploadKind(new Uint8Array([80,75,3,4]),'report.docx').mime).toContain('wordprocessingml'); });
  it('renders real Office text without executing document markup', async () => { const zip = zipSync({ 'word/document.xml': strToU8('<w:document xmlns:w="test"><w:p><w:t>Contract real</w:t></w:p></w:document>') }); const blob = { arrayBuffer: async()=>zip.buffer } as Blob; expect(await officePreview(blob,'application/vnd.openxmlformats-officedocument.wordprocessingml.document')).toBe('Contract real'); });
});
describe('independent original offline copy', () => {
  beforeEach(async()=> { await localOffline({op:'bind',owner}); await localOffline({op:'clear',owner}); });
  it('stores video bytes and metadata locally, then removes only the device copy', async()=> { const entry: OfflineEntry = {id:`media-${a}`,owner,title:file.name,category:'videos',favorite:false,updated:1,body:JSON.stringify(file),media:[{name:file.name,mime:file.mime,data:'aGVsbG8='}],automatic:false}; await localOffline({op:'put',owner,entry}); const saved=(await localOffline({op:'get',owner,id:entry.id})).entry; expect(saved?.media[0]?.data).toBe('aGVsbG8='); expect(localMediaFile(saved!)).toEqual(file); await localOffline({op:'delete',owner,id:entry.id}); expect((await localOffline({op:'get',owner,id:entry.id})).entry).toBeUndefined(); expect(file.path).toBe(`${a}/film.mp4`); });
});
