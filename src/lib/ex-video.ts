import { AI_ATTACH_MAX, isUuid, type AiAttachment } from './ex-ai';
/** Video accepts a written direction and optional photos, never documents. */
export const validVideoDraft = (prompt: string, photos: AiAttachment[]) => !!prompt.trim() && photos.length <= AI_ATTACH_MAX && photos.every((file) => file.kind === 'image');
/** Video is requested explicitly by choosing the video assistant and sending a prompt. */
export const VIDEO_MODEL = 'google/gemini-omni-1.2-flash';
export const VIDEO_MARK = ':::exai-video';
export const VIDEO_SECONDS = 5;
export const VIDEO_DAILY = 2;
export const VIDEO_TOTAL_DAILY = 20;
export const hasVideo = (body: string) => body.startsWith(`${VIDEO_MARK}\n`);
/** Clip and film answers are drawn by their players, never as text. */
export const videoShownBody = (body: string) => hasVideo(body) || body.startsWith(':::exai-film\n') ? '' : body.startsWith(':::exai-film-duration\n') ? body.slice(':::exai-film-duration\n'.length) : body;
export type VideoView = { state: 'queued' | 'in_progress' | 'saving' | 'completed' | 'failed' | 'unknown' | 'busy'; progress: number; url?: string };
/** Provider status is data: never treat missing or malformed status as completion. */
export function videoStatus(value: unknown): { state: 'queued' | 'in_progress' | 'completed' | 'failed'; progress: number } | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const state = v['status'];
  if (state !== 'queued' && state !== 'in_progress' && state !== 'completed' && state !== 'failed') return null;
  return { state, progress: typeof v['progress'] === 'number' && Number.isFinite(v['progress']) ? Math.min(100, Math.max(0, Math.round(v['progress']))) : 0 };
}

/** Stored videos use a deterministic own-folder path, including cleanup if a chat is deleted during saving. */
export function videoMessagePath(owner: string, message: { id: string; body: string }): string | null {
  return isUuid(owner) && isUuid(message.id) && hasVideo(message.body) ? `${owner}/video-${message.id}.mp4` : null;
}
