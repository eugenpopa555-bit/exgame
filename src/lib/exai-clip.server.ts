/**
 * Lets Gemini watch a clip for one answer of the signed-in EX AI chat: a YouTube link is passed as
 * it is; a video the person attached is handed to Gemini's file store and removed there after the
 * answer. Other networks' links are never downloaded: the answer says so and asks for the file.
 */
import { AI_BUCKET, type AiAttachment, type AiStreamEvent } from './ex-ai';
import { allowUsage } from './ex-ai-limits.server';
import { CLIP_DAILY, CLIP_TOTAL_DAILY, CLIP_VIDEO_MAX, clipLink, isClipFile, type ClipLink } from './exai-clip';

export type ClipMedia = { parts: { fileData: { fileUri: string; mimeType?: string } }[]; note: string; ground: boolean; failText: string; done: () => Promise<void> };
type Lang = 'ro' | 'ru' | 'en';
type Row = { role: string; body: string; attachments: AiAttachment[] };
const API = 'https://generativelanguage.googleapis.com';
const pick = (lang: Lang, ro: string, ru: string, en: string) => (lang === 'ru' ? ru : lang === 'en' ? en : ro);

const WATCH_NOTE = ' Videoclip: la acest mesaj ai primit videoclipul însuși, cu imagine și sunet; l-ai văzut și l-ai auzit cu adevărat. Dacă persoana nu a cerut altceva, spune pe scurt ce se întâmplă în el, ce obiecte și acțiuni apar și ce se vorbește, tradus în limba persoanei. La cerere: transcriere cu momentele [mm:ss], traducere, rezumat, rețetă cu ingrediente și pași numerotați, instrucțiuni pas cu pas, descriere și hashtaguri pentru postare. Când persoana cere verificarea afirmațiilor din clip, caută pe internet, spune pentru fiecare afirmație dacă este confirmată, falsă sau neverificabilă și numește sursele; nu inventa surse. Nu spune cine este o persoană privată după față sau voce. Descrie numai ce se vede și se aude cu adevărat; dacă sunetul lipsește sau nu se înțelege, spune asta.';

export const clipFailText = (lang: Lang) => pick(lang,
  'Nu am putut accesa acest videoclip (poate fi privat, restricționat sau prea lung). Salvează clipul în telefon și atașează-l aici din **+ → Video** (cel mult 24 MB), apoi întreabă-mă din nou.',
  'Не удалось открыть это видео (оно может быть закрытым, ограниченным или слишком длинным). Сохрани ролик в телефон и прикрепи его здесь через **+ → Видео** (до 24 МБ), затем спроси снова.',
  'I could not access this video (it may be private, restricted or too long). Save the clip to your phone and attach it here from **+ → Video** (at most 24 MB), then ask me again.');

function blockedNote(link: ClipLink, title: string): string {
  return ` Link video fără acces: persoana a trimis un link de pe ${link.platform} (${link.url}). ${link.platform} nu oferă fișierul video printr-un link și aplicația nu îl descarcă de acolo, deci NU ai văzut și NU ai auzit videoclipul. Nu descrie, nu rezuma și nu ghici ce conține.${title ? ` Singura informație publică este titlul sau descrierea postării: „${title}”; poți spune că doar atât vezi.` : ''} Spune scurt și prietenos că nu poți deschide clipul direct din link și că îl poți analiza complet dacă îl salvează în telefon și îl atașează din + → Video (cel mult 24 MB) sau, în aplicația Android, apasă Distribuie → EX AI pe fișierul video salvat. Linkurile YouTube le poți privi direct.`;
}

/** The public title of a TikTok post from TikTok's own embed endpoint; nothing else is read from the network. */
async function tiktokTitle(url: string): Promise<string> {
  try {
    const reply = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`, { headers: { accept: 'application/json' } });
    if (!reply.ok) return '';
    const data = await reply.json() as { title?: unknown; author_name?: unknown };
    const clean = (value: unknown) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f„”"]/g, ' ').replace(/\s+/g, ' ').trim() : '');
    return [clean(data.title).slice(0, 300), clean(data.author_name).slice(0, 60)].filter(Boolean).join(' — ');
  } catch { return ''; }
}

/** Hands a stored video to Gemini's file store and waits until it can be watched. */
export async function geminiUpload(key: string, bytes: Blob, mime: string): Promise<{ name: string; uri: string } | null> {
  const start = await fetch(`${API}/upload/v1beta/files`, { method: 'POST', headers: { 'x-goog-api-key': key, 'x-goog-upload-protocol': 'resumable', 'x-goog-upload-command': 'start', 'x-goog-upload-header-content-length': String(bytes.size), 'x-goog-upload-header-content-type': mime, 'content-type': 'application/json' }, body: JSON.stringify({ file: { display_name: 'clip' } }) });
  const target = start.headers.get('x-goog-upload-url');
  if (!start.ok || !target) { console.error('EX AI clip upload start', start.status); return null; }
  const sent = await fetch(target, { method: 'POST', headers: { 'x-goog-upload-offset': '0', 'x-goog-upload-command': 'upload, finalize', 'content-type': mime }, body: bytes });
  if (!sent.ok) { console.error('EX AI clip upload', sent.status); return null; }
  let file = (await sent.json() as { file?: { name?: string; uri?: string; state?: string } }).file;
  if (!file?.name || !file.uri) return null;
  const name = file.name;
  // Google reads the video before it can be asked about; short clips take a few seconds.
  for (let turn = 0; file?.state === 'PROCESSING' && turn < 40; turn++) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const check = await fetch(`${API}/v1beta/${name}`, { headers: { 'x-goog-api-key': key } });
    if (!check.ok) break;
    file = await check.json() as { name?: string; uri?: string; state?: string };
  }
  if (file?.state !== 'ACTIVE' || !file.uri) { await geminiForget(key, name); return null; }
  return { name, uri: file.uri };
}
export async function geminiForget(key: string, name: string): Promise<void> {
  try { await fetch(`${API}/v1beta/${name}`, { method: 'DELETE', headers: { 'x-goog-api-key': key } }); } catch { /* Google removes it by itself after two days. */ }
}

/**
 * Decides what the model may watch for this message. A new clip counts against the daily clip cap
 * (when the Admin switch has caps on); a follow-up question re-attaches the clip from the last two
 * exchanges so "translate it" works, and is skipped silently when over the cap.
 */
export async function prepareClip(owner: string, text: string, attachments: AiAttachment[], rows: Row[], lang: Lang, send: (event: AiStreamEvent) => void): Promise<ClipMedia | null> {
  let video = attachments.find((file) => isClipFile(file.mime)) ?? null;
  let link = video ? null : clipLink(text);
  const fresh = Boolean(video || link);
  if (!fresh) {
    for (const row of rows.slice(-4).reverse()) {
      if (row.role !== 'user') continue;
      video = row.attachments.find((file) => isClipFile(file.mime)) ?? null;
      const old = video ? null : clipLink(row.body);
      link = old?.watchable ? old : null;
      if (video || link) break;
    }
    if (!video && !link) return null;
  }
  const failText = clipFailText(lang);
  const none = { parts: [], ground: false, failText, done: async () => undefined };
  if (link && !link.watchable) return { ...none, note: blockedNote(link, link.platform === 'TikTok' ? await tiktokTitle(link.url) : '') };
  if (!(await allowUsage(`exai-account-clip:${owner}`, CLIP_DAILY, 86400)) || !(await allowUsage('exai-account-clip:all', CLIP_TOTAL_DAILY, 86400))) {
    return fresh ? { ...none, note: ' Videoclip: limita zilnică de videoclipuri analizate a fost atinsă, deci NU ai văzut acest videoclip. Spune-i persoanei asta scurt și să încerce mâine; nu descrie conținutul.' } : null;
  }
  send({ t: 'stage', stage: 'watch' });
  if (link) return { parts: [{ fileData: { fileUri: link.url } }], note: WATCH_NOTE, ground: true, failText, done: async () => undefined };
  const key = process.env['GOOGLE_API_KEY'];
  if (!video || !key) return null;
  const unread = { ...none, note: ' Videoclip atașat: fișierul video nu a putut fi citit acum, deci NU l-ai văzut. Spune asta scurt și roagă persoana să îl atașeze din nou; nu descrie conținutul.' };
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: blob } = await db.storage.from(AI_BUCKET).download(video.path);
  if (!blob || !blob.size || blob.size > CLIP_VIDEO_MAX) return fresh ? unread : null;
  const mime = video.mime === 'video/quicktime' ? 'video/mov' : video.mime;
  const stored = await geminiUpload(key, blob, mime);
  if (!stored) return fresh ? unread : null;
  return { parts: [{ fileData: { fileUri: stored.uri, mimeType: mime } }], note: WATCH_NOTE, ground: true, failText, done: () => geminiForget(key, stored.name) };
}
