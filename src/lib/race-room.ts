export function nextRaceUnread(count: number, mine: boolean, chatOpen: boolean) {
  return mine || chatOpen ? count : count + 1;
}

export function shouldShowRace(status: string, returnedToLobby: boolean) {
  return status === 'racing' && !returnedToLobby;
}

export function raceReadyStatus(players: { ready_at: string | null }[]) {
  const confirmed = players.filter(player => Boolean(player.ready_at)).length;
  return { confirmed, total: players.length, allReady: players.length >= 2 && confirmed === players.length };
}
