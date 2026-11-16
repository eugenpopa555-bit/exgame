import { useRouterState } from "@tanstack/react-router";
import { X, RotateCcw } from "lucide-react";
import { cancelUpload, useUploadJob, type UploadJob } from "@/lib/upload-queue";

function Row({ job, compact }: { job: UploadJob; compact?: boolean }) {
  const label = job.status === "error" ? "Nu s-a putut încărca" : job.status === "publishing" ? "Se publică…" : `Se încarcă ${job.kind === "story" ? "story-ul" : "postarea"}… ${job.pct}%`;
  return (
    <div className={`flex items-center gap-3 ${compact ? "" : "border-b border-border px-3 py-2"}`}>
      <span className="h-11 w-11 shrink-0 overflow-hidden rounded-md bg-muted">
        {job.video ? <video src={job.preview} muted playsInline className="h-full w-full object-cover" /> : <img src={job.preview} alt="" className="h-full w-full object-cover" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">{label}</p>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className={`h-full rounded-full transition-[width] duration-300 ${job.status === "error" ? "bg-destructive" : "bg-primary"}`} style={{ width: `${job.pct}%` }} />
        </div>
      </div>
      <button aria-label="Anulează încărcarea" onClick={cancelUpload} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-foreground">
        {job.status === "error" ? <RotateCcw size={16} /> : <X size={16} />}
      </button>
    </div>
  );
}

/** Inline row under the story strip in the social feed. */
export function UploadProgressRow() {
  const job = useUploadJob();
  return job ? <Row job={job} /> : null;
}

/** Top-of-screen banner elsewhere in the app while a post/story uploads. */
export function UploadProgressBanner() {
  const job = useUploadJob();
  const onFeed = useRouterState({ select: (s) => s.location.pathname === "/stiri" || s.location.pathname === "/stiri/" });
  if (!job || onFeed) return null;
  return (
    <div className="fixed inset-x-2 top-[max(0.5rem,env(safe-area-inset-top))] z-[140] rounded-xl border border-border bg-card/95 p-2 shadow-lg backdrop-blur">
      <Row job={job} compact />
    </div>
  );
}
