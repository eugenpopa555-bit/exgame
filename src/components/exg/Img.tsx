import { useSignedUrl } from "@/lib/storage";

export function StoredAvatar({
  bucket,
  path,
  fallback,
  className = "h-10 w-10",
}: {
  bucket: "avatars" | "clan-logos";
  path: string | null | undefined;
  fallback: string;
  className?: string;
}) {
  const url = useSignedUrl(bucket, path);
  return url ? (
    <img src={url} alt="" className={`${className} shrink-0 rounded-full object-cover`} />
  ) : (
    <span className={`${className} grid shrink-0 place-items-center rounded-full border border-border bg-muted font-display text-xs`}>
      {fallback.slice(0, 2).toUpperCase()}
    </span>
  );
}

/** Small pencil badge shown on an editable avatar. */
export function PencilBadge() {
  return (
    <span className="absolute bottom-0.5 right-0.5 grid h-8 w-8 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-glow transition-transform group-active:scale-95">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    </span>
  );
}
