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

const COMMUNITY_BASE = "https://developers.freefirecommunity.com/";

async function call(path: string, params: Record<string, string>): Promise<unknown | null> {
  // Preferred provider: developers.freefirecommunity.com (secret FF_COMMUNITY_API_KEY, sent as x-api-key).
  const communityKey = process.env["FF_COMMUNITY_API_KEY"];
  const base = communityKey ? COMMUNITY_BASE : process.env["FF_API_BASE_URL"];
  if (!base) {
    await log(path, "unavailable", "Free Fire provider not configured");
    return null;
  }
  if (communityKey && path === "api/v1/account") path = "api/v1/info";
  const url = new URL(path, base.endsWith("/") ? base : base + "/");
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, communityKey && k === "region" ? v.toLowerCase() : v));
  const headers: Record<string, string> = { "User-Agent": "EXGaming/1.0 (+https://exgame.lovable.app)" };
  if (communityKey) headers["x-api-key"] = communityKey;
  else if (process.env["FF_API_KEY"]) url.searchParams.set("key", process.env["FF_API_KEY"]!);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }
      if (!res.ok) {
        await log(path, "error", `HTTP ${res.status}`);
        return null;
      }
      const json = await res.json();
      await log(path, "ok", `${params["region"] ?? ""} ${params["uid"] ?? params["guildID"] ?? ""}`);
      return json;
    } catch (e) {
      if (attempt === 1) await log(path, "error", e instanceof Error ? e.message : "fetch failed");
    }
  }
  return null;
}

export async function lookupAccount(region: string, uid: string): Promise<{ status: FfStatus; data: FfAccount | null }> {
  let j = (await call("api/v1/account", { region, uid })) as any;
  if (!j?.basicInfo && process.env["FF_COMMUNITY_API_KEY"] && region.toLowerCase() !== "sg") {
    j = (await call("api/v1/account", { region: "sg", uid })) as any;
  }
  const b = j?.basicInfo ?? j?.AccountInfo ?? null;
  const nickname = str(b?.nickname ?? b?.AccountName);
  if (!nickname) return { status: "unavailable", data: null };
  const clan = j?.clanBasicInfo ?? j?.clan_info ?? j?.GuildInfo ?? null;
  return {
    status: "verified",
    data: { nickname, level: num(b?.level ?? b?.AccountLevel), guildId: str(clan?.clanId ?? clan?.GuildID) },
  };
}

export async function lookupGuild(region: string, guildId: string): Promise<{ status: FfStatus; data: FfGuild | null }> {
  const j = (await call("api/v1/guildInfo", { region, guildID: guildId })) as any;
  const g = j?.clan_info ?? j?.clanInfo ?? j?.clanBasicInfo ?? j ?? null;
  const name = str(g?.clanName ?? g?.GuildName);
  if (!name) return { status: "unavailable", data: null };
  return {
    status: "verified",
    data: {
      name,
      level: num(g?.clanLevel ?? g?.GuildLevel ?? g?.five),
      memberNum: num(g?.memberNum ?? g?.GuildMember ?? g?.seven),
      capacity: num(g?.capacity ?? g?.GuildCapacity ?? g?.six),
      captainId: str(g?.captainId ?? g?.GuildOwner ?? g?.four),
    },
  };
}
