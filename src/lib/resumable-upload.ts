import { Upload } from "tus-js-client";
import { supabase } from "@/integrations/supabase/client";

/** Chunked (6 MB) resumable upload so large videos are not rejected as one huge request. */
export async function resumableUpload(bucket: string, path: string, file: File, contentType: string, onProgress?: (pct: number) => void, signal?: AbortSignal) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Not signed in");
  const base = import.meta.env['VITE_SUPABASE_URL'] as string;
  await new Promise<void>((resolve, reject) => {
    const up = new Upload(file, {
      endpoint: `${base}/storage/v1/upload/resumable`,
      retryDelays: [0, 1000, 3000, 5000, 10000],
      headers: { authorization: `Bearer ${token}`, apikey: import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] as string, "x-upsert": "false" },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: 6 * 1024 * 1024,
      metadata: { bucketName: bucket, objectName: path, contentType, cacheControl: "3600" },
      onError: reject,
      onProgress: (sent, total) => onProgress?.(Math.round((sent / total) * 100)),
      onSuccess: () => resolve(),
    });
    signal?.addEventListener("abort", () => { void up.abort(true); reject(new Error("aborted")); });
    void up.findPreviousUploads().then((prev) => { if (prev[0]) up.resumeFromPreviousUpload(prev[0]); up.start(); });
  });
}
