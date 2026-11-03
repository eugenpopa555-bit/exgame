import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Bucket = "avatars" | "clan-logos" | "chat-images" | "site-media";
const cache = new Map<string, { url: string; exp: number }>();

export async function signedUrl(bucket: Bucket, path: string): Promise<string | null> {
  const k = bucket + "/" + path;
  const hit = cache.get(k);
  if (hit && hit.exp > Date.now()) return hit.url;
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  if (!data?.signedUrl) return null;
  cache.set(k, { url: data.signedUrl, exp: Date.now() + 3300_000 });
  return data.signedUrl;
}

export function useSignedUrl(bucket: Bucket, path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (!path) return setUrl(null);
    signedUrl(bucket, path).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [bucket, path]);
  return url;
}

const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** Validates type/size and downsizes large photos before upload. */
export async function prepareImage(file: File, maxMb: number, maxSide = 1280): Promise<Blob | null> {
  if (!OK_TYPES.includes(file.type) || file.size > 15 * 1024 * 1024) return null;
  if (file.type === "image/gif") return file.size <= maxMb * 1024 * 1024 ? file : null;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.85));
    return blob && blob.size <= maxMb * 1024 * 1024 ? blob : null;
  } catch {
    return null;
  }
}

export async function uploadImage(bucket: Bucket, folder: string, blob: Blob): Promise<string | null> {
  const ext = blob.type === "image/gif" ? "gif" : "webp";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type });
  return error ? null : path;
}
