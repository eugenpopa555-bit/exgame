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
