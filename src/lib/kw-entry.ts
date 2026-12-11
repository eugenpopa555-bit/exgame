/** Opening a lobby is independent of accepting the clan-war challenge. */
export function kwPlusAction(isApprovedLeader: boolean): 'accept' | 'chat' {
  return isApprovedLeader ? 'accept' : 'chat';
}
/** Open requests split so the caller's own clan request is listed before everyone else's. */
export function splitOwnFirst<T extends { from_clan_id: string }>(wars: readonly T[], clanId: string | null): { own: T[]; others: T[] } {
  const own = clanId ? wars.filter((w) => w.from_clan_id === clanId) : [];
  const others = clanId ? wars.filter((w) => w.from_clan_id !== clanId) : [...wars];
  return { own, others };
}

/** Any active clan member posts a KW request directly; no leader approval step. */
export function newWarStatus(targeted: boolean): 'pending' | 'open' {
  return targeted ? 'pending' : 'open';
}
