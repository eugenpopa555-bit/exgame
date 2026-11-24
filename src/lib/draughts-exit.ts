/** Presentation of the existing free-match consequences; never authorizes stakes. */
export function draughtsExitPolicy(opponent: 'robot' | 'player', active: boolean, spectator = false) {
  return { confirm: active, forfeitsMatch: active && opponent === 'player' && !spectator, diamondsLost: 0 };
}