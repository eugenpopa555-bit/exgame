/** Personal media catalog DTOs: never contains a permanent public storage URL. */
export const MEDIA_CATEGORIES = ['images', 'videos', 'pdf', 'audio', 'documents', 'other'] as const;
export type MediaCategory = typeof MEDIA_CATEGORIES[number];
export type MediaFile = { id: string; path: string; name: string; mime: string; size_bytes: number; category: string; chat_id: string | null; created_at: string; favorite: boolean };
export function mediaCategory(mime: string): MediaCategory {
  if (mime.startsWith('image/')) return 'images';
  if (mime.startsWith('video/')) return 'videos';
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('text/') || mime.startsWith('application/vnd.') || mime === 'application/msword') return 'documents';
  return 'other';
}
export function mediaFolder(owner: string, mime: string, name: string) { return `users/${owner}/${mediaCategory(mime)}/${name}`; }
export function mediaFilter(file: MediaFile, category: string, search: string, offlineIds: Set<string> = new Set()) {
  return (!category || category === 'all' || (category === 'favorites' ? file.favorite : category === 'offline' ? offlineIds.has(file.id) : file.category === category)) && file.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
}
export function mediaSize(size: number) { return size >= 1048576 ? `${(size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`; }
