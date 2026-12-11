/** What a spoken EX AI call remembers from the saved conversation it was started in. */
export type VoiceMemory = { role: 'user' | 'assistant'; text: string }[];
type Db = typeof import('@/integrations/supabase/client.server').supabaseAdmin;

export const VOICE_MEMORY_ROWS = 16;
export const VOICE_MEMORY_MESSAGE = 700;
export const VOICE_MEMORY_TOTAL = 6000;

/** Chat text as it should be remembered by voice: link syntax and layout marks removed. */
function spoken(body: string) {
  return body
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The most recent messages (given oldest → newest) that fit the provider's startup budget,
 * still oldest → newest. Empty messages, such as a picture without words, are left out.
 */
export function voiceMemory(rows: { role: string; body: string | null }[]): VoiceMemory {
  const kept: VoiceMemory = [];
  let total = 0;
  for (const row of [...rows].reverse()) {
    if (kept.length >= VOICE_MEMORY_ROWS) break;
    const text = spoken(row.body ?? '').slice(0, VOICE_MEMORY_MESSAGE);
    if (!text || (row.role !== 'user' && row.role !== 'assistant')) continue;
    if (total + text.length > VOICE_MEMORY_TOTAL) break;
    total += text.length;
    kept.push({ role: row.role, text });
  }
  return kept.reverse();
}

/** Reads the caller's own unlocked conversation; anything else yields no memory. */
export async function loadVoiceMemory(db: Db, userId: string, threadId: string | null): Promise<VoiceMemory> {
  if (!threadId) return [];
  const { data: thread } = await db.from('ai_threads').select('id').eq('id', threadId).eq('user_id', userId).eq('locked', false).maybeSingle();
  if (!thread) return [];
  const { data: rows } = await db.from('ai_messages').select('role, body').eq('thread_id', thread.id).order('created_at', { ascending: false }).limit(VOICE_MEMORY_ROWS * 2);
  return voiceMemory((rows ?? []).reverse());
}

/** The remembered messages in the shape the live session takes at startup. */
export function voiceMemoryInput(memory: VoiceMemory) {
  return memory.map((row) => row.role === 'assistant'
    ? { type: 'message' as const, role: 'assistant' as const, content: [{ type: 'output_text' as const, text: row.text }] }
    : { type: 'message' as const, role: 'user' as const, content: [{ type: 'input_text' as const, text: row.text }] });
}

/** How the call opens: a first greeting for a new conversation, a continuation for a saved one. */
export function voiceOpening(ru: boolean, remembered: boolean) {
  if (!remembered) return ru
    ? 'Начни разговор сейчас. Спокойно поздоровайся как EX AI, спроси, чем можешь помочь, и слушай ответ.'
    : 'Începe conversația acum. Salută calm, ca EX AI, întreabă cu ce poți ajuta și apoi ascultă.';
  return ru
    ? 'Это продолжение сохранённого разговора. Не представляйся и не здоровайся заново. Одной короткой фразой напомни, о чём вы говорили, и спроси, как продолжить.'
    : 'Aceasta este continuarea conversației salvate. Nu te prezenta și nu saluta din nou. Amintește într-o propoziție scurtă despre ce ați vorbit și întreabă cum continuați.';
}
