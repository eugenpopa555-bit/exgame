export const SOCIALS = ["tiktok", "instagram", "facebook", "telegram", "vk"] as const;
export type Social = (typeof SOCIALS)[number];
export const SOCIAL_LABEL: Record<Social, string> = { tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook", telegram: "Telegram", vk: "VK" };
export const SOCIAL_BASE: Record<Social, string> = {
  tiktok: "https://www.tiktok.com/@",
  instagram: "https://www.instagram.com/",
  facebook: "https://www.facebook.com/",
  telegram: "https://t.me/",
  vk: "https://vk.com/",
};
const hosts: Record<Social, string[]> = {
  tiktok: ["tiktok.com"], instagram: ["instagram.com"],
  facebook: ["facebook.com", "fb.com"], telegram: ["t.me", "telegram.me"],
  vk: ["vk.com", "vk.ru"],
};

/** Normalize a handle or an existing social URL to a browser-safe HTTPS link. */
export function socialUrl(kind: Social, value: string | null | undefined): string | null {
  const input = value?.trim();
  if (!input) return null;
  const hasProtocol = /^[a-z][a-z\d+.-]*:/i.test(input);
  const bareLink = hosts[kind].some((host) => new RegExp(`^(?:www\\.)?${host.replaceAll(".", "\\.")}(?:/|$)`, "i").test(input));
  if (hasProtocol || bareLink || input.startsWith("//")) {
    try {
      const url = new URL(input.startsWith("//") ? `https:${input}` : hasProtocol ? input : `https://${input}`);
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return null;
      const host = url.hostname.toLowerCase();
      if (!hosts[kind].some((allowed) => host === allowed || host.endsWith(`.${allowed}`))) return null;
      url.protocol = "https:";
      return url.href;
    } catch { return null; }
  }
  const handle = input.replace(/^@/, "");
  if (!/^[a-z\d_.-]+$/i.test(handle)) return null;
  return new URL(`${SOCIAL_BASE[kind]}${handle}`).href;
}