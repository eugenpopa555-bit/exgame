import { describe, expect, it } from 'vitest';
import { VOICE_MEMORY_ROWS, VOICE_MEMORY_TOTAL, voiceMemory, voiceMemoryInput, voiceOpening } from '@/lib/ex-ai-voice-memory.server';

describe('EX AI voice remembers the saved conversation', () => {
  it('keeps the most recent messages in spoken order, without link syntax or empty rows', () => {
    const memory = voiceMemory([
      { role: 'user', body: 'Cum câștig la EX RUNNER?' },
      { role: 'assistant', body: '**10.000 de puncte** = 110 💎. Vezi [Jocuri](/gaming).' },
      { role: 'assistant', body: '' },
      { role: 'system', body: 'ignorat' },
      { role: 'user', body: 'Și la dame?' },
    ]);
    expect(memory).toEqual([
      { role: 'user', text: 'Cum câștig la EX RUNNER?' },
      { role: 'assistant', text: '10.000 de puncte = 110 💎. Vezi Jocuri.' },
      { role: 'user', text: 'Și la dame?' },
    ]);
  });

  it('drops the oldest messages first when the conversation is longer than the startup budget', () => {
    const rows = Array.from({ length: 40 }, (_, index) => ({ role: index % 2 ? 'assistant' : 'user', body: `mesaj ${index} ${'x'.repeat(650)}` }));
    const memory = voiceMemory(rows);
    expect(memory.length).toBeLessThanOrEqual(VOICE_MEMORY_ROWS);
    expect(memory.reduce((sum, row) => sum + row.text.length, 0)).toBeLessThanOrEqual(VOICE_MEMORY_TOTAL);
    expect(memory.at(-1)?.text.startsWith('mesaj 39 ')).toBe(true);
    expect(memory.some((row) => row.text.startsWith('mesaj 0 '))).toBe(false);
  });

  it('hands the memory to the live session with the right text part per speaker', () => {
    expect(voiceMemoryInput([{ role: 'user', text: 'Salut' }, { role: 'assistant', text: 'Bună' }])).toEqual([
      { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Salut' }] },
      { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Bună' }] },
    ]);
  });

  it('greets only a new conversation and continues a saved one without introducing itself again', () => {
    const bytes = (text: string) => new TextEncoder().encode(text).length;
    for (const ru of [false, true]) {
      expect(bytes(voiceOpening(ru, false))).toBeLessThanOrEqual(480);
      expect(bytes(voiceOpening(ru, true))).toBeLessThanOrEqual(480);
    }
    expect(voiceOpening(false, false)).toContain('Salută');
    expect(voiceOpening(false, true)).toContain('Nu te prezenta și nu saluta din nou');
    expect(voiceOpening(true, true)).toContain('Не представляйся');
  });
});
