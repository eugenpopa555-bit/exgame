export type GameClan = { id: string; captainId: string | null; name: string };

export function canRegisterGameClan(uid: string, clan: GameClan | null | undefined): boolean {
  return !!clan && /^\d{4,}$/.test(clan.id) && clan.id !== uid && clan.captainId === uid && clan.name.length > 0;
}

export function verifiedClanRank(uid: string, captainId: string | null): "leader" | "member" {
  return captainId === uid ? "leader" : "member";
}

export function clanEntryMode(ready: boolean, membershipStatus: string | null | undefined, ledClanStatus: string | null | undefined): "loading" | "clan" | "create" {
  if (!ready) return "loading";
  if (membershipStatus === "active" || membershipStatus === "pending" || (ledClanStatus && ledClanStatus !== "rejected")) return "clan";
  return "create";
}