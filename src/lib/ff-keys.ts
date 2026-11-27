// Client-safe rules for the Free Fire provider keys managed from Admin.
export const FF_KEY_LIMIT = 10;

/** A key is accepted only as one unbroken token of 8–512 characters; anything else is refused, never trimmed into shape. */
export function normalizeFfKey(raw: unknown): string | null {
  const key = String(raw ?? "").trim();
  if (key.length < 8 || key.length > 512 || /\s/.test(key)) return null;
  return key;
}

export function normalizeFfKeyLabel(raw: unknown): string {
  return String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
}

export type FfKeySource = "admin" | "secret" | "none";

/** A key saved from Admin always wins; the project secret is used only when Admin holds none. */
export function pickFfKey(saved: string | null | undefined, secret: string | null | undefined): { key: string | null; source: FfKeySource } {
  if (saved) return { key: saved, source: "admin" };
  if (secret) return { key: secret, source: "secret" };
  return { key: null, source: "none" };
}
