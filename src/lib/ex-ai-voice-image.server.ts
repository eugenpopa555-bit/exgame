import { editImage, generateImage } from '@lovable.dev/ai-gateway';
import { allowAction } from './rate-limit.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { AI_BUCKET, AI_DAILY_IMAGES, threadTitle, type AiAttachment } from './ex-ai';
import type { VoiceImageShape, VoiceSavedMessage } from './ex-ai-voice';

type Db = typeof import('@/integrations/supabase/client.server').supabaseAdmin;
const IMAGE_MODEL = 'openai/gpt-image-2.5-sunburst';
const SIZES = { square: '1024x1024', wide: '1536x1024', tall: '1024x1536' } as const;

/** The picture tool the spoken assistant's backend may call. */
export const VOICE_IMAGE_TOOL = {
  type: 'function' as const,
  name: 'generate_image',
  description: 'Creează o imagine pe care jucătorul a cerut-o cu vocea. Imaginea apare pe ecranul lui, în pagina vocală, în cel mult un minut, și se salvează în chat.',
  strict: true,
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['prompt', 'caption', 'edit_last', 'shape'],
    properties: {
      prompt: { type: 'string', description: 'Descriere detaliată în engleză a imaginii dorite sau a modificării cerute.' },
      caption: { type: 'string', description: 'O propoziție scurtă pentru jucător, în limba lui, care însoțește imaginea în chat.' },
      edit_last: { type: 'boolean', description: 'true doar când jucătorul cere schimbarea imaginii create mai devreme în această convorbire; altfel false.' },
      shape: { type: 'string', enum: ['square', 'wide', 'tall'], description: 'Forma imaginii.' },
    },
  },
};

export type VoiceImageArgs = { prompt: string; caption: string; shape: VoiceImageShape; editPath: string | null };
export type VoiceImageResult =
  | { threadId: string; url: string; path: string; message: VoiceSavedMessage }
  | { error: 'failed' | 'refused' };

/** Reads the tool arguments the model produced; anything malformed is refused before a paid call. */
export function parseVoiceImageArgs(raw: string): { prompt: string; caption: string; shape: VoiceImageShape; edit: boolean } | null {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object') return null;
  const args = value as Record<string, unknown>;
  const prompt = typeof args['prompt'] === 'string' ? args['prompt'].trim().slice(0, 4000) : '';
  if (!prompt) return null;
  const shape = args['shape'] === 'wide' || args['shape'] === 'tall' ? args['shape'] : 'square';
  return { prompt, caption: typeof args['caption'] === 'string' ? args['caption'].trim().slice(0, 600) : '', shape, edit: args['edit_last'] === true };
}

/**
 * A spoken picture request spends exactly like a written one: refused while the administrator's credit
 * pause is on, and counted against the same daily picture limit of the player.
 */
export async function reserveVoiceImage(userId: string): Promise<'ok' | 'credits' | 'image_limit'> {
  if (await aiCreditsPaused()) return 'credits';
  return (await allowAction(`ai-img:${userId}`, AI_DAILY_IMAGES, 86400)) ? 'ok' : 'image_limit';
}

/** The caller's own unlocked conversation for the picture: the open one, else the one this call is writing, else a new one. */
export async function voiceThread(db: Db, userId: string, threadId: string | null, since: string, title: string): Promise<string | null> {
  if (threadId) {
    const { data } = await db.from('ai_threads').select('id').eq('id', threadId).eq('user_id', userId).eq('locked', false).maybeSingle();
    if (data) return data.id;
  }
  const { data: recent } = await db.from('ai_threads').select('id').eq('user_id', userId).eq('locked', false).eq('archived', false).gte('updated_at', since).order('updated_at', { ascending: false }).limit(1);
  const found = recent?.[0]?.id;
  if (found) return found;
  const { data: created } = await db.from('ai_threads').insert({ user_id: userId, title }).select('id').single();
  return created?.id ?? null;
}

/**
 * Draws the picture, stores it in the player's private folder and adds it to their chat as an EX AI message.
 * Runs to the end even when the call is closed meanwhile, so a paid picture is never lost.
 */
export async function makeVoiceImage(db: Db, userId: string, threadId: string | null, since: string, args: VoiceImageArgs, ru: boolean): Promise<VoiceImageResult> {
  let b64: string | undefined;
  if (args.editPath?.startsWith(`${userId}/gen-`)) {
    const { data: blob } = await db.storage.from(AI_BUCKET).download(args.editPath);
    if (!blob) return { error: 'failed' };
    const result = await editImage({ model: IMAGE_MODEL, image: new File([blob], 'source.jpg', { type: blob.type || 'image/jpeg' }), prompt: args.prompt, quality: 'medium', output_format: 'jpeg' });
    b64 = result.data?.[0]?.b64_json;
  } else {
    const result = await generateImage({ model: IMAGE_MODEL, prompt: args.prompt, size: SIZES[args.shape], quality: 'medium', output_format: 'jpeg' });
    b64 = result.data?.[0]?.b64_json;
  }
  if (!b64) return { error: 'refused' };
  const path = `${userId}/gen-${crypto.randomUUID()}.jpg`;
  const { error: uploadError } = await db.storage.from(AI_BUCKET).upload(path, Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { contentType: 'image/jpeg' });
  if (uploadError) return { error: 'failed' };
  const attachment: AiAttachment = { kind: 'image', path, name: 'ex-ai.jpg', mime: 'image/jpeg', generated: true, prompt: args.prompt.slice(0, 600) };
  const fallback = ru ? 'Голосовой разговор' : 'Conversație vocală';
  const thread = await voiceThread(db, userId, threadId, since, threadTitle(args.caption, fallback));
  if (!thread) return { error: 'failed' };
  const { data: row, error } = await db.from('ai_messages').insert({ thread_id: thread, user_id: userId, role: 'assistant', body: args.caption, attachments: [attachment] }).select('id, body, created_at').single();
  if (error || !row) return { error: 'failed' };
  await db.from('ai_threads').update({ updated_at: new Date().toISOString() }).eq('id', thread);
  const { data: link } = await db.storage.from(AI_BUCKET).createSignedUrl(path, 3600);
  if (!link?.signedUrl) return { error: 'failed' };
  return { threadId: thread, url: link.signedUrl, path, message: { id: row.id, role: 'assistant', body: row.body, created_at: row.created_at, attachments: [attachment] } };
}
