// Read-only Free Fire data adapter. Runs on the server only.
// Provider: a deployment of github.com/LegiteriumZ/Free-Fire-API whose base URL is stored
// in the FF_API_BASE_URL secret (optional FF_API_KEY sent as ?key=). Without it, every
// lookup returns status "unavailable" — we never invent data.

import { pickFfKey } from "./ff-keys";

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

// The provider key comes from Admin (service-only ff_api_keys, latest activation wins) and falls
// back to the FF_COMMUNITY_API_KEY secret. Kept briefly in memory so lookups do not query per call.
const KEY_TTL_MS = 30_000;
let keyCache: { at: number; key: string | null } | null = null;

async function communityKeyValue(): Promise<string | null> {
  const secret = process.env["FF_COMMUNITY_API_KEY"] ?? null;
  if (keyCache && Date.now() - keyCache.at < KEY_TTL_MS) return pickFfKey(keyCache.key, secret).key;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("ff_api_keys").select("key_value").order("activated_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    keyCache = { at: Date.now(), key: data?.key_value ?? null };
    return pickFfKey(keyCache.key, secret).key;
  } catch {
    // A failed read is not "no key saved": use the last known key, uncached, and retry next call.
    return pickFfKey(keyCache?.key ?? null, secret).key;
  }
}

/** Called after Admin changes keys: the next lookup reads the new key and old partial results are dropped. */
export function forgetCommunityKey() {
  keyCache = null;
  cache.clear();
}

export type FfKeyProbe = { profile: boolean; stats: boolean; guild: boolean | null };

/** Checks one key against the three provider endpoints for a real player; returns only pass/fail. */
export async function probeCommunityKey(key: string, region: string, uid: string): Promise<FfKeyProbe> {
  const get = async (path: string, params: Record<string, string>) => {
    try {
      const url = new URL(path, COMMUNITY_BASE);
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
      const res = await fetch(url, { headers: { "x-api-key": key, "User-Agent": "EXGaming/1.0 (+https://exgame.lovable.app)" }, signal: AbortSignal.timeout(8000) });
      return res.ok ? ((await res.json()) as any) : null;
    } catch {
      return null;
    }
  };
  let r = region.toLowerCase();
  let info = await get("api/v1/info", { region: r, uid });
  if (!info?.basicInfo && r !== "sg") { r = "sg"; info = await get("api/v1/info", { region: r, uid }); }
  if (!info?.basicInfo) return { profile: false, stats: false, guild: null };
  const stats = await get("api/v1/stats", { region: r, uid });
  const guildId = str(info?.clanBasicInfo?.clanId);
  const guild = guildId ? await get("api/v1/guild", { region: r, guildId }) : null;
  return {
    profile: true,
    stats: !!(stats?.brCareer_solo || stats?.brCareer_duo || stats?.brCareer_squad),
    guild: guildId ? !!(guild?.clan_info ?? guild?.clanInfo ?? guild?.clanBasicInfo) : null,
  };
}

async function call(path: string, params: Record<string, string>): Promise<unknown | null> {
  // Preferred provider: developers.freefirecommunity.com (key sent as x-api-key).
  const communityKey = await communityKeyValue();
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
        if (attempt === 1) { await log(path, "error", `HTTP ${res.status} (provider down)`); return null; }
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }
      if (!res.ok) {
        // 404 is the provider's answer for "no such player/guild here", not an outage.
        await log(path, res.status === 404 ? "not_found" : "error", `HTTP ${res.status}`);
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

// rawBasic carries the untouched provider fields (ranks, season, region) for callers that need them.
export type FfAccountFull = FfAccount & { serverRegion: string | null; queriedRegion: string; clan: (FfGuild & { id: string }) | null; rawBasic: any; prime: number | null };

function parseGuild(g: any): FfGuild | null {
  const name = str(g?.clanName ?? g?.GuildName);
  if (!name) return null;
  return {
    name,
    level: num(g?.clanLevel ?? g?.GuildLevel ?? g?.five),
    memberNum: num(g?.memberNum ?? g?.GuildMember ?? g?.seven),
    capacity: num(g?.capacity ?? g?.GuildCapacity ?? g?.six),
    captainId: str(g?.captainId ?? g?.GuildOwner ?? g?.four),
  };
}

const SG_CLUSTER = new Set(["eu", "ru", "cis"]);

/**
 * Which provider cluster to ask first, then second. EU/RU/CIS accounts live on the community
 * provider's "sg" cluster, so asking their own region first only produced a 404 on every lookup.
 */
export function accountRegionOrder(region: string, community: boolean): [string, string | null] {
  if (!community || region.toLowerCase() === "sg") return [region, null];
  return SG_CLUSTER.has(region.toLowerCase()) ? ["SG", region] : [region, "SG"];
}

// The community provider serves CIS/RU/EU accounts from its "sg" cluster; the account's real
// server comes back in basicInfo.region (e.g. "RU"). We report it but never overwrite the user's region.
export async function lookupAccount(region: string, uid: string): Promise<{ status: FfStatus; data: FfAccountFull | null }> {
  const [first, second] = accountRegionOrder(region, !!(await communityKeyValue()));
  let queriedRegion = first;
  let j = (await call("api/v1/account", { region: first, uid })) as any;
  if (!j?.basicInfo && second) {
    queriedRegion = second;
    j = (await call("api/v1/account", { region: second, uid })) as any;
  }
  const b = j?.basicInfo ?? j?.AccountInfo ?? null;
  const nickname = str(b?.nickname ?? b?.AccountName);
  if (!nickname) return { status: "unavailable", data: null };
  const c = j?.clanBasicInfo ?? j?.clan_info ?? j?.GuildInfo ?? null;
  const cid = str(c?.clanId ?? c?.GuildID);
  const g = parseGuild(c);
  return {
    status: "verified",
    data: {
      nickname,
      level: num(b?.level ?? b?.AccountLevel),
      guildId: cid,
      serverRegion: str(b?.region),
      queriedRegion,
      clan: cid && g ? { ...g, id: cid } : null,
      rawBasic: b,
      prime: parsePrime(j),
    },
  };
}

/** Prime level (1-8) only when the provider actually reports it; never guessed. */
export function parsePrime(j: any): number | null {
  const b = j?.basicInfo ?? j?.AccountInfo ?? {};
  const cands = [b?.primeLevel?.primeLevel, b?.primeLevel?.level, b?.primeLevel, b?.primeInfo?.primeLevel, b?.primeInfo?.level, j?.primeLevel?.primeLevel, j?.primeLevel, j?.primeInfo?.primeLevel, j?.primeInfo?.level, b?.prime, b?.vipLevel];
  for (const c of cands) {
    const n = typeof c === "string" ? Number(c) : c;
    if (typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 8) return n;
  }
  return null;
}

export type GuildResult = { status: FfStatus; data: (FfGuild & { weeklyPoints: number | null }) | null; source: "guild" | "captain" | null; guildApi: "ok" | "offline" };

// Guild endpoint first (has weeklyActivityPoints = proto field 37 / "thirtyseven").
// If it is down, fall back to the captain's account info for name/level/members/leader (no points).
export async function lookupGuild(region: string, guildId: string, captainUid?: string | null): Promise<GuildResult> {
  const j = (await call("api/v1/guild", { region, guildId })) as any;
  const raw = j?.clan_info ?? j?.clanInfo ?? j?.clanBasicInfo ?? null;
  const g = parseGuild(raw);
  if (g && str(raw?.clanId ?? guildId) === guildId) {
    const wp = num(raw?.weeklyActivityPoints ?? raw?.thirtyseven);
    return { status: "verified", data: { ...g, weeklyPoints: wp }, source: "guild", guildApi: "ok" };
  }
  if (captainUid) {
    const a = await lookupAccount(region, captainUid);
    if (a.data?.clan && a.data.clan.id === guildId) {
      const { id: _id, ...rest } = a.data.clan;
      return { status: "verified", data: { ...rest, weeklyPoints: null }, source: "captain", guildApi: "offline" };
    }
  }
  return { status: "unavailable", data: null, source: null, guildApi: "offline" };
}

// ---- Player profile: ranks + BR career stats (all real, nothing invented) ----

export type FfModeStats = {
  eliminations: number | null;
  games: number | null;
  wins: number | null;
  headshots: number | null;
  knockdowns: number | null;
  helpUps: number | null;
  top3: number | null;
  top5: number | null;
  top10: number | null;
  elimsByVehicle: number | null;
  highestMatchElims: number | null;
};

export type FfRanks = {
  brRank: number | null;
  brPoints: number | null;
  brMaxRank: number | null;
  csRank: number | null;
  csPoints: number | null;
  csMaxRank: number | null;
  seasonId: number | null;
};

const EMPTY: FfModeStats = {
  eliminations: null, games: null, wins: null, headshots: null, knockdowns: null,
  helpUps: null, top3: null, top5: null, top10: null, elimsByVehicle: null, highestMatchElims: null,
};

function parseMode(raw: any): FfModeStats {
  if (!raw) return { ...EMPTY };
  const s = raw.stats ?? {};
  return {
    eliminations: num(raw?.eliminations),
    games: num(raw?.games),
    wins: num(raw?.wins),
    headshots: num(s?.headshots),
    knockdowns: num(s?.knockdowns),
    helpUps: num(s?.helpUps),
    top3: num(s?.top3),
    top5: num(s?.top5),
    top10: num(s?.top10),
    elimsByVehicle: num(s?.elimsByVehicle),
    highestMatchElims: num(s?.highestMatchElims),
  };
}

// Simple in-memory cache so repeated profile opens don't burn the provider quota.
const CACHE_TTL_MS = 30 * 60 * 1000;
const PARTIAL_TTL_MS = 2 * 60 * 1000;
const cache = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value as T;
  const value = await load();
  // A profile whose career stats failed is kept only briefly, so stats return soon after the provider recovers.
  const partial = value !== null && typeof value === "object" && (value as { br?: unknown }).br === null;
  if (value !== null) cache.set(key, { at: partial ? Date.now() - CACHE_TTL_MS + PARTIAL_TTL_MS : Date.now(), value });
  return value;
}

export type FfProfileResult = {
  status: FfStatus;
  account: (FfAccountFull & { ranks: FfRanks; likes: number | null }) | null;
  br: { solo: FfModeStats; duo: FfModeStats; squad: FfModeStats } | null;
  cs: FfModeStats | null; // CS career stats are not offered by the provider (HTTP 403) — stays null, never faked
  fetchedAt: string;
};

export async function lookupProfile(region: string, uid: string): Promise<FfProfileResult> {
  const fetchedAt = new Date().toISOString();
  // Refresh affiliation on every open; only career statistics use the longer cache.
  const acc = await lookupAccount(region, uid);
  if (acc.status !== "verified" || !acc.data) return { status: "unavailable", account: null, br: null, cs: null, fetchedAt };
  const key = `profile:${region.toLowerCase()}:${uid}`;
  const fresh = await cached(key, async () => {
    if (!acc.data) return null;
    // Stats must be queried with the region that actually found the account (the SG cluster
    // serves CIS/RU/EU); the raw region would 404 for those players.
    const raw = (await call("api/v1/stats", { region: acc.data.queriedRegion, uid }).catch(() => null)) as any;
    const b = (acc.data as any).rawBasic ?? null; // rank fields live on basicInfo
    const ranks: FfRanks = b
      ? {
          brRank: num(b?.rank),
          brPoints: num(b?.rankingPoints),
          brMaxRank: num(b?.maxRank),
          csRank: num(b?.csRank),
          csPoints: num(b?.csRankingPoints),
          csMaxRank: num(b?.csMaxRank),
          seasonId: num(b?.seasonId),
        }
      : { brRank: null, brPoints: null, brMaxRank: null, csRank: null, csPoints: null, csMaxRank: null, seasonId: null };
    return {
      account: { ...acc.data, ranks, likes: num(b?.liked) }, // basicInfo.liked = real profile likes
      br: raw
        ? { solo: parseMode(raw?.brCareer_solo), duo: parseMode(raw?.brCareer_duo), squad: parseMode(raw?.brCareer_squad) }
        : null,
      cs: null,
    };
  });
  if (!fresh) return { status: "unavailable", account: null, br: null, cs: null, fetchedAt };
  return { status: "verified", account: { ...fresh.account, ...acc.data }, br: fresh.br, cs: null, fetchedAt };
}

// lookupAccount currently strips rank fields, so keep raw basicInfo available to lookupProfile.

