import { z } from "zod";

export const repostPreview = z.string().max(1400000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/).optional();

export function decodeRepostPreview(value: string): Uint8Array {
  const encoded = value.split(",")[1];
  if (!encoded) throw new Error("Invalid preview");
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  if (bytes.length > 1024 * 1024 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new Error("Invalid preview");
  return bytes;
}

/** Capture only the actual mounted post media, never another player's profile. */
export async function captureRepostPreview(id: string): Promise<string | undefined> {
  const elements = document.querySelectorAll<HTMLVideoElement | HTMLImageElement>(`[data-social-media="${id}"] video, [data-social-media="${id}"] img`);
  for (const media of elements) {
    if (media instanceof HTMLVideoElement && (!media.videoWidth || media.readyState < 2)) {
      await new Promise<void>((resolve) => {
        const done = () => { clearTimeout(timer); media.removeEventListener('loadeddata', done); media.removeEventListener('error', done); resolve(); };
        const timer = setTimeout(done, 5000);
        media.addEventListener('loadeddata', done, { once: true });
        media.addEventListener('error', done, { once: true });
      });
    }
    const width = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
    const height = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
    if (!width || !height) continue;
    try {
      const scale = Math.min(1, 960 / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const context = canvas.getContext("2d");
      if (!context) continue;
      context.drawImage(media, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL("image/jpeg", 0.8);
      if (repostPreview.safeParse(result).success) return result;
    } catch { /* Cross-origin media falls back to its original private file. */ }
  }
  return undefined;
}