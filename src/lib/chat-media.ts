/** Chat media rules shared by private and clan chats. The database repeats the type and size checks. */
export const CHAT_VIDEO_MAX = 100 * 1024 * 1024;
const VIDEO_EXT: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
const EXT_MIME: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", qt: "video/quicktime", webm: "video/webm" };

export function isChatVideo(path: string | null | undefined) {
  return !!path && /\.(mp4|mov|webm)$/i.test(path);
}

/** Phones sometimes give saved videos an empty type; fall back to the file name. */
export function chatVideoType(file: { type: string; name: string }): { mime: string; ext: string } | null {
  const named = EXT_MIME[file.name.split(".").pop()?.toLowerCase() ?? ""];
  const mime = VIDEO_EXT[file.type] ? file.type : named;
  const ext = mime ? VIDEO_EXT[mime] : undefined;
  return mime && ext ? { mime, ext } : null;
}

export function looksLikeVideo(file: { type: string; name: string }) {
  return file.type.startsWith("video/") || chatVideoType(file) !== null;
}

/** A centered time appears on a new day or after an hour of silence. */
export function needsStamp(prevIso: string | null | undefined, iso: string) {
  if (!prevIso) return true;
  return new Date(prevIso).toDateString() !== new Date(iso).toDateString() || Date.parse(iso) - Date.parse(prevIso) > 3600_000;
}

export function chatStamp(iso: string, ru: boolean, now = new Date()) {
  const d = new Date(iso);
  const locale = ru ? "ru-RU" : "ro-RO";
  const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(now) - start(d)) / 86400000);
  if (days <= 0) return time;
  if (days === 1) return `${ru ? "ВЧЕРА" : "IERI"}, ${time}`;
  const date = d.toLocaleDateString(locale, { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" as const } : {}) });
  return `${date.toUpperCase()}, ${time}`;
}

/** One to three emoji alone are shown large, without a bubble. */
export function emojiOnly(text: string | null | undefined) {
  const t = (text ?? "").trim();
  if (!t || !/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f|\s)+$/u.test(t)) return false;
  const count = t.replace(/\p{Emoji_Modifier}|\ufe0f|\s/gu, "").split("\u200d").join("").match(/\p{Extended_Pictographic}|\p{Regional_Indicator}/gu)?.length ?? 0;
  return t.includes("\u200d") ? count <= 8 : count <= 3;
}

export function mediaClock(seconds: number) {
  const s = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
