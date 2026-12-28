import { describe, expect, it } from 'vitest';
import { detectTool, requestMode, selectedTool, wantsVideoCreation } from '@/lib/exai-tool-intent';

describe('local EX AI tool intent', () => {
  const examples = [
    ['sport', 'Fotbal și meciuri', 'Футбол и команды', 'Football teams'],
    ['music', 'Melodii și artiști', 'Музыка и песни', 'Songs and artists'],
    ['video', 'Generează un videoclip cu o pisică', 'Создай видео с котом', 'Create a video of a cat'],
    ['calendar', 'Amintește-mi mâine', 'Напомни завтра', 'Remind me tomorrow'],
    ['maps', 'Un traseu spre Chișinău', 'Маршрут в Кишинёв', 'Route to Chisinau'],
    ['developer', 'Scrie cod Python', 'Напиши код', 'Write JavaScript code'],
    ['creative', 'Generează o imagine', 'Нарисуй картинку', 'Draw a picture'],
    ['document', 'Creează un PDF', 'Создай документ PDF', 'Create a PDF document'],
    ['school', 'Explică tema la matematică', 'Помоги с уроком', 'Explain my homework'],
    ['computer', 'Repară Windows', 'Мой компьютер', 'My computer is slow'],
    ['gaming', 'Ajută-mă în Free Fire', 'Помоги в игре', 'Minecraft games'],
  ] as const;
  for (const [tool, ...phrases] of examples) for (const phrase of phrases) it(`${phrase} → ${tool}`, () => expect(detectTool(phrase)).toBe(tool));
  it('unknown and word substrings stay general', () => { expect(detectTool('Salut')).toBeNull(); expect(detectTool('decoder')).toBeNull(); });
  it('manual selection wins over automatic detection', () => expect(selectedTool('fotbal', 'music', true)).toBe('music'));
  it('X/disabled detection stays off as text grows', () => expect(selectedTool('Generează un videoclip cu o pisică', null, false)).toBe('general'));
  it('general manually selected is also preserved', () => expect(selectedTool('fotbal', 'general', true)).toBe('general'));
  it('automatic detection resumes when enabled', () => expect(selectedTool('fotbal', null, true)).toBe('sport'));
  it('a social video link never generates a paid clip', () => expect(requestMode('video', 'Explică https://youtube.com/watch?v=123', null)).toBe('general'));
  it('video analysis is not generation', () => expect(requestMode('video', 'Summarise this video', null)).toBe('general'));
  it('explicit creation reuses video generation', () => expect(requestMode('video', 'Create a video of a cat', null)).toBe('video'));
  it('manual video selection retains the existing prompt-only flow', () => expect(requestMode('video', 'A cat walking', 'video')).toBe('video'));
  it('negated generation never starts video', () => expect(wantsVideoCreation('Nu genera video')).toBe(false));
  it('maps/documents/calendar reuse universal chat tools', () => { for (const tool of ['maps', 'document', 'calendar'] as const) expect(requestMode(tool, 'prompt', tool)).toBe('general'); });
  it('multi-tool request prioritizes the requested output', () => expect(detectTool('Fă un PDF despre fotbal')).toBe('document'));
});
