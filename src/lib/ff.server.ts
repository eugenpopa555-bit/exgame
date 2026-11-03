// Read-only Free Fire data adapter. Runs on the server only.
// Provider: a deployment of github.com/LegiteriumZ/Free-Fire-API whose base URL is stored
// in the FF_API_BASE_URL secret (optional FF_API_KEY sent as ?key=). Without it, every
// lookup returns status "unavailable" — we never invent data.

export type FfStatus = "verified" | "unavailable";
export type FfAccount = { nickname: string; level: number | null; guildId: string | null };
export type FfGuild = {
  name: string;
  level: number | null;
  memberNum: number | null;
  capacity: number | null;
  captainId: string | null;
};

export const REGIONS = ["EU", "IND", "BR", "SG", "RU", "ID", "TW", "US", "VN", "TH", "ME", "PK", "CIS", "BD", "NA", "SAC"] as const;

function str(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  return String(v);
}
function num(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && v !== null && v !== "" ? n : null;
}

async function log(endpoint: string, status: string, message: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("api_sync_logs").insert({ endpoint, status, message: message.slice(0, 500) });
  } catch {
    /* logging must never break the request */
  }
}

async function call(path: string, params: Record<string, string>): Promise<unknown | null> {
  const base = process.env["FF_API_BASE_URL"];
  if (!base) {
    await log(path, "unavailable", "FF_API_BASE_URL not configured");
    return null;
  }
  const url = new URL(path, base.endsWith("/") ? base : base + "/");
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const key = process.env["FF_API_KEY"];
  if (key) url.searchParams.set("key", key);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }
      if (!res.ok) {
        await log(path, "error", `HTTP ${res.status}`);
        return null;
      }
      const json = await res.json();
      await log(path, "ok", `${params.region ?? ""} ${params.uid ?? params.guildID ?? ""}`);
      return json;
    } catch (e) {
      if (attempt === 1) await log(path, "error", e instanceof Error ? e.message : "fetch failed");
    }
  }
  return null;
}

export async function lookupAccount(region: string, uid: string): Promise<{ status: FfStatus; data: FfAccount | null }> {
  const j = (await call("api/v1/account", { region, uid })) as Record<string, any> | null;
  const b = j?.basicInfo ?? j?.AccountInfo ?? null;
  const nickname = str(b?.nickname ?? b?.AccountName);
  if (!nickname) return { status: "unavailable", data: null };
  const clan = j?.clanBasicInfo ?? j?.GuildInfo ?? null;
  return {
    status: "verified",
    data: { nickname, level: num(b?.level ?? b?.AccountLevel), guildId: str(clan?.clanId ?? clan?.GuildID) },
  };
}

export async function lookupGuild(region: string, guildId: string): Promise<{ status: FfStatus; data: FfGuild | null }> {
  const j = (await call("api/v1/guildInfo", { region, guildID: guildId })) as Record<string, any> | null;
  const g = j?.clanBasicInfo ?? j ?? null;
  const name = str(g?.clanName ?? g?.GuildName);
  if (!name) return { status: "unavailable", data: null };
  return {
    status: "verified",
    data: {
      name,
      level: num(g?.clanLevel ?? g?.GuildLevel),
      memberNum: num(g?.memberNum ?? g?.GuildMember),
      capacity: num(g?.capacity ?? g?.GuildCapacity),
      captainId: str(g?.captainId ?? g?.GuildOwner),
    },
  };
}
