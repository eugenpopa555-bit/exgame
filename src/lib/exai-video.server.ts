import { downloadVideo, generateVideo, getVideo, GatewayError, type VideoRequest } from '@lovable.dev/ai-gateway';
import { z } from 'zod';
import { AI_BUCKET, AI_FILE_MAX, ownsPath, type AiAttachment } from './ex-ai';
import { accountFileKind } from './exai-account';
import { toBase64 } from './ex-ai.server';
import { accountFromRequest } from './exai-account.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { allowUsage } from './ex-ai-limits.server';
import { filmSlotFree } from './exai-film.server';
import { VIDEO_DAILY, VIDEO_MODEL, VIDEO_TOTAL_DAILY, validVideoDraft, videoStatus, type VideoView } from './ex-video';
const JOB_LIFETIME = 48 * 60 * 60_000;
type VideoInput = Extract<VideoRequest, { model: typeof VIDEO_MODEL }>['input'];
const admin = async () => (await import('@/integrations/supabase/client.server')).supabaseAdmin;

/** Called only from the authenticated send path, never from a rendered card or a status poll. */
export async function startAccountVideo(accountId: string, messageId: string, prompt: string, photos: AiAttachment[] = []): Promise<void> {
  if (!validVideoDraft(prompt, photos) || photos.some((file) => !ownsPath(accountId, file.path))) return;
  const db = await admin();
  // A film in work owns the account's one generation slot.
  if (!(await filmSlotFree(db, accountId))) return;
  // Permanent per-message claim plus a partial unique account index: retries and tabs cannot pay twice.
  let { error: claim } = await db.from('exai_video_jobs').insert({ message_id: messageId, account_id: accountId });
  if (claim?.code === '23505') {
    // Reconcile the existing job before a NEW prompt: no need to reopen its old conversation.
    // An ambiguous job remains protected until the provider's documented 48-hour lifetime ends.
    const { data: active } = await db.from('exai_video_jobs').select('*').eq('account_id', accountId).in('state', ['submitting', 'queued', 'in_progress', 'saving', 'unknown']).maybeSingle();
    let terminal: 'completed' | 'failed' | null = null;
    if (active && Date.now() - Date.parse(active.created_at) >= JOB_LIFETIME) terminal = 'failed';
    else if (active?.job_id) {
      try { const status = videoStatus(await getVideo(active.job_id)); if (status?.state === 'completed' || status?.state === 'failed') terminal = status.state; }
      catch { /* An ambiguous result must not start a second live generation. */ }
    }
    if (active && terminal) {
      await db.from('exai_video_jobs').update({ state: terminal, updated_at: new Date().toISOString() }).eq('message_id', active.message_id).eq('updated_at', active.updated_at);
      // The immutable message primary key still refuses resubmission of the SAME prompt.
      ({ error: claim } = await db.from('exai_video_jobs').insert({ message_id: messageId, account_id: accountId }));
    }
  }
  if (claim) return;
  const set = async (state: 'failed' | 'unknown') => { await db.from('exai_video_jobs').update({ state, updated_at: new Date().toISOString() }).eq('message_id', messageId); };
  if (await aiCreditsPaused() || !(await allowUsage(`exai-account-video:${accountId}`, VIDEO_DAILY, 86400)) || !(await allowUsage('exai-account-video:all', VIDEO_TOTAL_DAILY, 86400))) { await set('failed'); return; }
  try {
    let input: VideoInput = prompt;
    if (photos.length) {
      const parts: Exclude<VideoInput, string> = [{ type: 'text', text: prompt }];
      // Send inline bytes, not public URLs. Check actual stored content, not browser MIME claims.
      for (const photo of photos) {
        const { data: blob, error } = await db.storage.from(AI_BUCKET).download(photo.path);
        if (error || !blob || blob.size > AI_FILE_MAX || !blob.size) { await set('failed'); return; }
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const kind = accountFileKind(bytes, photo.name);
        if (kind?.kind !== 'image') { await set('failed'); return; }
        parts.push({ type: 'image', data: toBase64(bytes), mime_type: kind.mime });
      }
      input = parts;
    }
    const job = await generateVideo({ model: VIDEO_MODEL, input, response_format: { type: 'video', duration: '5s', resolution: '360p', aspect_ratio: '16:9' } });
    const { error } = await db.from('exai_video_jobs').update({ job_id: job.id, state: job.status, progress: Math.max(0, Math.min(100, Math.round(job.progress))), updated_at: new Date().toISOString() }).eq('message_id', messageId);
    if (error) console.error('EX AI video job could not be saved', messageId);
  } catch (error) {
    // Unknown outcomes stay claimed. Never repeat a potentially billed generation.
    if (error instanceof GatewayError && error.ids?.jobId) {
      await db.from('exai_video_jobs').update({ job_id: error.ids.jobId, state: 'queued', updated_at: new Date().toISOString() }).eq('message_id', messageId);
    } else await set(error instanceof GatewayError && error.outcome !== 'unknown' ? 'failed' : 'unknown');
    console.error('EX AI video submission failed', error instanceof GatewayError ? error.code : 'unknown');
  }
}

/** Account-scoped status lookup; completed content is streamed into private storage for replay. */
export async function accountVideoStatus(request: Request): Promise<Response> {
  const account = await accountFromRequest(request);
  if (!account) return new Response('Unauthorized', { status: 401 });
  const input = z.object({ messageId: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response('Bad request', { status: 400 });
  const db = await admin(), messageId = input.data.messageId;
  const reply = (view: VideoView) => Response.json(view, { headers: { 'cache-control': 'private, no-store' } });
  const { data: row } = await db.from('exai_video_jobs').select('*').eq('message_id', messageId).eq('account_id', account.id).maybeSingle();
  if (!row) return reply({ state: 'busy', progress: 0 });
  if (row.path) {
    const { data } = await db.storage.from(AI_BUCKET).createSignedUrl(row.path, 3600);
    return data?.signedUrl ? reply({ state: 'completed', progress: 100, url: data.signedUrl }) : reply({ state: 'saving', progress: 100 });
  }
  if (row.state === 'failed') return reply({ state: 'failed', progress: row.progress });
  if (Date.now() - Date.parse(row.created_at) >= JOB_LIFETIME) {
    await db.from('exai_video_jobs').update({ state: 'failed', updated_at: new Date().toISOString() }).eq('message_id', messageId);
    return reply({ state: 'failed', progress: row.progress });
  }
  if (!row.job_id && (row.state === 'unknown' || Date.now() - Date.parse(row.created_at) > 120000)) {
    await db.from('exai_video_jobs').update({ state: 'unknown', updated_at: new Date().toISOString() }).eq('message_id', messageId);
    return reply({ state: 'unknown', progress: row.progress });
  }
  if (!row.job_id) return reply({ state: 'queued', progress: 0 });
  try {
    const status = videoStatus(await getVideo(row.job_id));
    if (!status) return reply({ state: 'unknown', progress: row.progress });
    if (status.state !== 'completed') {
      await db.from('exai_video_jobs').update({ state: status.state, progress: status.progress, updated_at: new Date().toISOString() }).eq('message_id', messageId).neq('state', 'saving').neq('state', 'completed');
      return reply(status);
    }
    // One storage writer. An expired writer may retry downloading the same completed job, never generating it.
    const { data: locked } = await db.from('exai_video_jobs').update({ state: 'saving', updated_at: new Date().toISOString() }).eq('message_id', messageId).eq('updated_at', row.updated_at).or(`state.neq.saving,updated_at.lt.${new Date(Date.now() - 120000).toISOString()}`).select('message_id').maybeSingle();
    if (!locked) return reply({ state: 'saving', progress: 100 });
    const path = `${account.id}/video-${messageId}.mp4`;
    const video = await downloadVideo(row.job_id);
    let size = 0;
    const bounded = video.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(chunk, controller) { size += chunk.byteLength; if (size > 24 * 1024 * 1024) throw new Error('Video exceeds storage limit'); controller.enqueue(chunk); } }));
    const { error: stored } = await db.storage.from(AI_BUCKET).upload(path, bounded, { contentType: 'video/mp4', upsert: true });
    if (stored) throw new Error('Video could not be stored');
    const { data: saved, error } = await db.from('exai_video_jobs').update({ state: 'completed', progress: 100, path, updated_at: new Date().toISOString() }).eq('message_id', messageId).select('message_id').maybeSingle();
    if (error || !saved) { await db.storage.from(AI_BUCKET).remove([path]); throw new Error('Video record disappeared'); }
    const { data: link } = await db.storage.from(AI_BUCKET).createSignedUrl(path, 3600);
    return link?.signedUrl ? reply({ state: 'completed', progress: 100, url: link.signedUrl }) : reply({ state: 'saving', progress: 100 });
  } catch (error) {
    console.error('EX AI video status unavailable', error instanceof GatewayError ? error.code : 'storage');
    return new Response('Video status unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
