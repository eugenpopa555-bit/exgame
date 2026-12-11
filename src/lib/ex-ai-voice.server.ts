import { allowAction } from './rate-limit.server';
import { threadTitle } from './ex-ai';
import type { VoiceSavedMessage } from './ex-ai-voice';

type Db = typeof import('@/integrations/supabase/client.server').supabaseAdmin;
export type VoiceSaveResult = { threadId: string; messages: VoiceSavedMessage[] } | { error: 'limit' | 'failed' };

/**
 * Stores spoken turns as normal chat messages in the caller's own conversation.
 * `threadId` must already be proven readable by the caller; anything else starts a new conversation.
 */
export async function saveVoiceTurns(db: Db, userId: string, threadId: string | null, turns: { role: 'user' | 'assistant'; text: string }[], ru: boolean): Promise<VoiceSaveResult> {
  const { data: profile } = await db.from('profiles').select('banned').eq('id', userId).maybeSingle();
  if (!profile || profile.banned || !turns.length) return { error: 'failed' };
  if (!(await allowAction(`ai-voice-save:${userId}`, 400, 86400))) return { error: 'limit' };
  let thread: string | null = null;
  let created = false;
  if (threadId) {
    const { data } = await db.from('ai_threads').select('id').eq('id', threadId).eq('user_id', userId).maybeSingle();
    thread = data?.id ?? null;
  }
  if (!thread) {
    const first = turns.find((turn) => turn.role === 'user') ?? turns[0];
    const { data, error } = await db.from('ai_threads').insert({ user_id: userId, title: threadTitle(first?.text ?? '', ru ? 'Голосовой разговор' : 'Conversație vocală') }).select('id').single();
    if (error || !data) return { error: 'failed' };
    thread = data.id; created = true;
  }
  const now = Date.now();
  const { data: rows, error } = await db.from('ai_messages')
    .insert(turns.map((turn, index) => ({ thread_id: thread, user_id: userId, role: turn.role, body: turn.text, attachments: [], created_at: new Date(now + index).toISOString() })))
    .select('id, role, body, created_at');
  if (error || !rows) {
    if (created) await db.from('ai_threads').delete().eq('id', thread);
    return { error: 'failed' };
  }
  await db.from('ai_threads').update({ updated_at: new Date(now + turns.length).toISOString() }).eq('id', thread);
  const messages = rows.map((row) => ({ id: row.id, role: row.role === 'assistant' ? 'assistant' as const : 'user' as const, body: row.body, created_at: row.created_at }))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { threadId: thread, messages };
}
