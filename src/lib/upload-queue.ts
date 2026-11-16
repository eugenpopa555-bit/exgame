import { useSyncExternalStore } from "react";

export type UploadJob = { id: string; kind: "story" | "post"; preview: string; video: boolean; pct: number; status: "uploading" | "publishing" | "error" };
let job: UploadJob | null = null;
let controller: AbortController | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
function set(next: UploadJob | null) { job = next; emit(); }

export function useUploadJob() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => job, () => null);
}
export function uploadBusy() { return !!job && job.status !== "error"; }

/** Runs a social upload in the background so the composer can close; survives page changes. */
export function startUpload(opts: { kind: "story" | "post"; file: File; video: boolean; run: (signal: AbortSignal, onPct: (p: number) => void, onPublishing: () => void) => Promise<void>; onDone: () => void; onError: () => void }) {
  if (job?.preview) URL.revokeObjectURL(job.preview);
  controller = new AbortController();
  const c = controller;
  const id = crypto.randomUUID();
  set({ id, kind: opts.kind, preview: URL.createObjectURL(opts.file), video: opts.video, pct: 0, status: "uploading" });
  const alive = () => job?.id === id && !c.signal.aborted;
  opts.run(c.signal, (p) => { if (alive()) set({ ...job!, pct: p }); }, () => { if (alive()) set({ ...job!, pct: 100, status: "publishing" }); })
    .then(() => { if (job?.id === id) { URL.revokeObjectURL(job.preview); set(null); } opts.onDone(); })
    .catch(() => { if (c.signal.aborted) return; if (job?.id === id) set({ ...job!, status: "error" }); opts.onError(); });
}
export function cancelUpload() {
  controller?.abort();
  if (job?.preview) URL.revokeObjectURL(job.preview);
  set(null);
}
