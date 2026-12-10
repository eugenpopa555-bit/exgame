import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { signMedia } from "@/lib/media.functions";
import { defaultAvatarUrl } from "@/lib/default-avatars";

type Bucket = "avatars" | "clan-logos" | "chat-images" | "site-media" | "ai-chat";
const cache = new Map<string, { url: string; exp: number }>();
const pending = new Map<string, Promise<string | null>>();

export async function signedUrl(bucket: Bucket, path: string): Promise<string | null> {
  const defaultUrl = bucket === "avatars" ? defaultAvatarUrl(path) : null;
  if (defaultUrl) return defaultUrl;
  const k = bucket + "/" + path;
  const displayMedia = bucket === 'avatars' || bucket === 'clan-logos';
  // Only the public display signer is shared. Private storage reads keep their
  // current caller's access checks instead of reusing another session's URL.
  const hit = displayMedia ? cache.get(k) : undefined;
  if (hit && hit.exp > Date.now()) return hit.url;
  const inFlight = displayMedia ? pending.get(k) : undefined;
  if (inFlight) return inFlight;
  const read = async () => {
    let url: string | null;
    if (bucket === 'avatars' || bucket === 'clan-logos') {
      url = (await signMedia({ data: { bucket, paths: [path] } }))[path] ?? null;
    } else {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 600); // short-lived: a link must not outlive lost chat access for long
      if (error) throw error;
      url = data?.signedUrl ?? null;
    }
    if (url && displayMedia) cache.set(k, { url, exp: Date.now() + 3300_000 });
    return url;
  };
  if (!displayMedia) return read();
  const request = read().finally(() => pending.delete(k));
  pending.set(k, request);
  return request;
}

export function useSignedUrl(bucket: Bucket, path: string | null | undefined) {
  const key = bucket + '/' + (path ?? '');
  const [snapshot, setSnapshot] = useState<{ key: string; url: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    if (!path) return;
    let retries = 0, failed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      void signedUrl(bucket, path).then(url => {
        if (!live) return;
        failed = false; retries = 0;
        setSnapshot({ key, url });
      }).catch(() => {
        if (!live) return;
        failed = true;
        // These operations only sign/read media; never reuse this retry for
        // uploads, room ticks, messages, prizes or other state-changing calls.
        if (retries < 2) { retries++; timer = setTimeout(load, retries * 1000); }
      });
    };
    const recover = () => {
      if (!failed || document.visibilityState === 'hidden') return;
      if (timer !== undefined) clearTimeout(timer);
      retries = 0; load();
    };
    load();
    window.addEventListener('online', recover);
    document.addEventListener('visibilitychange', recover);
    return () => {
      live = false;
      if (timer !== undefined) clearTimeout(timer);
      window.removeEventListener('online', recover);
      document.removeEventListener('visibilitychange', recover);
    };
  }, [bucket, path, key]);
  const url = snapshot?.key === key ? snapshot.url : null;
  return bucket === "avatars" ? defaultAvatarUrl(path) ?? url : url;
}

const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"];

/** Validates type/size and downsizes large photos before upload. */
export async function prepareImage(file: File, maxMb: number, maxSide = 1280): Promise<Blob | null> {
  if ((!OK_TYPES.includes(file.type) && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)) || file.size > 15 * 1024 * 1024) return null;
  if (file.type === "image/gif") return file.size <= maxMb * 1024 * 1024 ? file : null;
  try {
    let bmp: ImageBitmap | HTMLImageElement;
    try {
      bmp = await createImageBitmap(file);
    } catch {
      const url = URL.createObjectURL(file);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        bmp = image;
      } finally { URL.revokeObjectURL(url); }
    }
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    const context = c.getContext("2d");
    if (!context) return null;
    context.drawImage(bmp, 0, 0, c.width, c.height);
    if ('close' in bmp) bmp.close();
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
    return blob && blob.size <= maxMb * 1024 * 1024 ? blob : null;
  } catch {
    return null;
  }
}

export async function uploadImage(bucket: Bucket, folder: string, blob: Blob, onProgress?: (percent: number) => void): Promise<string | null> {
  const ext = blob.type === "image/gif" ? "gif" : blob.type === "image/jpeg" ? "jpg" : blob.type === "image/png" ? "png" : "webp";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  if (onProgress) {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return null;
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${import.meta.env['VITE_SUPABASE_URL']}/storage/v1/object/${bucket}/${path}`);
      xhr.setRequestHeader('apikey', import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY']);
      xhr.setRequestHeader('Authorization', `Bearer ${data.session.access_token}`);
      xhr.setRequestHeader('Content-Type', blob.type);
      xhr.timeout = 120000;
      xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.min(99, Math.round(event.loaded / event.total * 100))); };
      xhr.onload = () => { const ok = xhr.status >= 200 && xhr.status < 300; if (ok) onProgress(100); resolve(ok ? path : null); };
      xhr.onerror = xhr.ontimeout = xhr.onabort = () => resolve(null);
      xhr.send(blob);
    });
  }
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type });
  return error ? null : path;
}

/** Uploads a chat video in resumable chunks; the caller validated type and size, the database checks them again. */
export async function uploadChatVideo(folder: string, file: File, type: { mime: string; ext: string }, onProgress?: (percent: number) => void): Promise<string> {
  const { resumableUpload } = await import("@/lib/resumable-upload");
  const path = `${folder}/${crypto.randomUUID()}.${type.ext}`;
  await resumableUpload("chat-images", path, file, type.mime, onProgress);
  return path;
}

/** Uploads a recorded voice clip to the caller's side of a private conversation; the database rechecks type and size. */
export async function uploadChatVoice(folder: string, clip: { blob: Blob; mime: string; ext: string }): Promise<string | null> {
  const path = `${folder}/${crypto.randomUUID()}.${clip.ext}`;
  const { error } = await supabase.storage.from("chat-images").upload(path, clip.blob, { contentType: clip.mime });
  return error ? null : path;
}
