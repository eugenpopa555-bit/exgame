import { z } from "zod";
export const socialMime = z.enum([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);
export const socialUpload = z.object({
  kind: z.enum(["story", "post"]),
  mime: socialMime,
  bytes: z
    .number()
    .int()
    .positive()
    .max(500 * 1024 * 1024),
});
export function socialDescription(kind: "story" | "post", text: string) {
  if (kind === "story" && text) throw new Error("Story has no description");
  return z.string().max(2200).parse(text);
}
export function storyAvailable(expires: string, now = Date.now()) {
  return Date.parse(expires) > now;
}
export type SocialAuthor = {
  id: string;
  nickname: string | null;
  uid: string | null;
  level: number | null;
  avatar: string | null;
  clanName: string | null;
};
export type SocialItem = {
  id: string;
  kind: "story" | "post";
  path: string;
  mime: string;
  description: string;
  publishedAt: string;
  expiresAt: string | null;
  author: SocialAuthor;
  likes: number;
  comments: number;
  reposts: number;
  liked: boolean;
  reposted: boolean;
  repostedBy: SocialAuthor[];
};
export type SocialComment = {
  id: string;
  body: string;
  createdAt: string;
  edited?: boolean;
  likes?: number;
  liked?: boolean;
  author: SocialAuthor;
};
export function socialDestination(value: unknown) {
  return typeof value === "string" && /^\/stiri\/(story|postare)\/[0-9a-f-]{36}$/i.test(value)
    ? value
    : null;
}

/** Phones sometimes give saved videos an empty or generic type; infer from the file name. */
export function socialFileMime(f: { type: string; name: string }) {
  if (socialMime.safeParse(f.type).success) return f.type;
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", mov: "video/quicktime", qt: "video/quicktime" };
  return map[ext] ?? f.type;
}
