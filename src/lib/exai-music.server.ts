import { generateMusic } from '@lovable.dev/ai-gateway';
import { allowAction } from './rate-limit.server';
import { allowUsage } from './ex-ai-limits.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { accountFromRequest } from './exai-account.server';
import { AI_ATTACH_MAX, AI_BUCKET, parseAttachments, type AiAttachment } from './ex-ai';
import { ACCOUNT_MUSIC_DAILY, ACCOUNT_MUSIC_TOTAL_DAILY, MUSIC_MIME, MUSIC_MODEL, MUSIC_MS, aiSongs, songFileName } from './ex-music';

const DAY = 86400;
const reply = (body: { attachment: AiAttachment } | { error: 'credits' | 'limit' | 'busy' | 'failed' }, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/**
 * Composes the song an answer offered, once, for the account that owns that answer. The description
 * comes from the stored answer, never from the browser; the credit pause and the daily caps decide
 * whether the owner's credits are spent, and a song already composed is returned without paying again.
 */
export async function makeAccountSong(request: Request): Promise<Response> {
  const account = await accountFromRequest(request);
  if (!account) return new Response('Unauthorized', { status: 401 });
  let messageId = '';
  try { const input = await request.json() as { messageId?: unknown }; if (typeof input.messageId === 'string') messageId = input.messageId; } catch { /* Refused below. */ }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(messageId)) return new Response('Bad request', { status: 400 });
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: message } = await db.from('exai_messages').select('id, chat_id, body, attachments').eq('id', messageId).eq('role', 'assistant').maybeSingle();
  if (!message) return new Response('Not found', { status: 404 });
  const { data: chat } = await db.from('exai_chats').select('id').eq('id', message.chat_id).eq('account_id', account.id).maybeSingle();
  if (!chat) return new Response('Not found', { status: 404 });
  const song = aiSongs(message.body)[0];
  if (!song) return new Response('Not found', { status: 404 });
  const name = songFileName(song.title);
  const kept = parseAttachments(message.attachments, account.id);
  const made = kept.find((file) => file.mime === MUSIC_MIME && file.name === name);
  if (made) return reply({ attachment: made });
  if (kept.length >= AI_ATTACH_MAX) return reply({ error: 'failed' });
  // One composing at a time per answer: a second tap or a second tab waits instead of paying twice. The claim lapses so a failed try can be repeated.
  if (!(await allowAction(`exai-account-music-msg:${message.id}`, 1, 180))) return reply({ error: 'busy' });
  if (await aiCreditsPaused()) return reply({ error: 'credits' });
  if (!(await allowUsage(`exai-account-music:${account.id}`, ACCOUNT_MUSIC_DAILY, DAY))) return reply({ error: 'limit' });
  if (!(await allowUsage('exai-account-music:all', ACCOUNT_MUSIC_TOTAL_DAILY, DAY))) return reply({ error: 'limit' });
  let bytes: Uint8Array;
  try {
    const audio = await generateMusic({ model: MUSIC_MODEL, prompt: song.prompt, music_length_ms: MUSIC_MS });
    bytes = new Uint8Array(await audio.arrayBuffer());
  } catch (error) {
    console.error('EX AI song could not be composed', error instanceof Error ? error.message : 'unknown');
    return reply({ error: 'failed' });
  }
  if (bytes.length < 1024) return reply({ error: 'failed' });
  const path = `${account.id}/song-${crypto.randomUUID()}.mp3`;
  const { error: stored } = await db.storage.from(AI_BUCKET).upload(path, bytes, { contentType: MUSIC_MIME });
  if (stored) return reply({ error: 'failed' });
  const attachment: AiAttachment = { kind: 'file', path, name, mime: MUSIC_MIME, generated: true, prompt: song.prompt };
  const { error } = await db.from('exai_messages').update({ attachments: [...kept, attachment] }).eq('id', message.id);
  if (error) { await db.storage.from(AI_BUCKET).remove([path]); return reply({ error: 'failed' }); }
  return reply({ attachment });
}
