import { describe, it, expect } from 'vitest';
import { hasVideo, validVideoDraft, videoShownBody, videoStatus, videoMessagePath } from '@/lib/ex-video';
import { parseAccountChat } from '@/lib/exai-account';
import { STUDIO, STUDIO_IDS, parseStudio } from '@/lib/ex-ai-studio';
describe('EX AI video prompt mode', () => {
  it('accepts photos plus a prompt, keeps text-only videos and rejects documents or missing directions', () => {
    const photo = { kind: 'image' as const, path: 'own/photo.jpg', name: 'photo.jpg', mime: 'image/jpeg' };
    expect(validVideoDraft('Fă poza să se miște', [photo, photo])).toBe(true);
    expect(validVideoDraft('Un dragon', [])).toBe(true);
    expect(validVideoDraft(' ', [photo])).toBe(false);
    expect(validVideoDraft('Animează', [{ ...photo, kind: 'file' }])).toBe(false);
    expect(validVideoDraft('Animează', Array(5).fill(photo))).toBe(false);
  });
  it('offers video as a real separate choice without removing the existing assistants', () => {
    expect(STUDIO_IDS).toContain('video');
    expect(STUDIO_IDS).toEqual(['general', 'school', 'sport', 'computer', 'music', 'gaming', 'developer', 'creative', 'video', 'calendar']);
    expect(STUDIO.video.name).toBe('EX AI VIDEO');
    expect(parseStudio('video')).toBe('video');
    expect(parseAccountChat({ text: 'Un dragon de cristal', mode: 'video', attachments: [] })?.mode).toBe('video');
  });
  it('recognises only the stored video marker, not ordinary text about video', () => {
    expect(hasVideo(':::exai-video\nUn dragon')).toBe(true);
    expect(hasVideo('Fă un video')).toBe(false);
    expect(videoShownBody(':::exai-video\nUn dragon')).toBe('');
    expect(videoShownBody('Salut')).toBe('Salut');
  });
  it('includes generated video in own-chat cleanup but never an ordinary or forged message', () => {
    const owner = '11111111-1111-4111-8111-111111111111', id = '22222222-2222-4222-8222-222222222222';
    expect(videoMessagePath(owner, { id, body: ':::exai-video\nDragon' })).toBe(`${owner}/video-${id}.mp4`);
    expect(videoMessagePath(owner, { id, body: 'Salut' })).toBeNull();
    expect(videoMessagePath(owner, { id: '../private', body: ':::exai-video\nDragon' })).toBeNull();
  });
  it('keeps provisional provider progress distinct from completed video', () => {
    expect(videoStatus({ status: 'in_progress', progress: 32.4 })).toEqual({ state: 'in_progress', progress: 32 });
    expect(videoStatus({ status: 'completed', progress: 100 })).toEqual({ state: 'completed', progress: 100 });
    expect(videoStatus({ status: 'failed' })).toEqual({ state: 'failed', progress: 0 });
    expect(videoStatus({ progress: 100 })).toBeNull();
    expect(videoStatus({ status: 'made-up' })).toBeNull();
  });
});
