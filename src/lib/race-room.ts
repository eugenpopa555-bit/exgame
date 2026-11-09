export function nextRaceUnread(count: number, mine: boolean, chatOpen: boolean) {
  return mine || chatOpen ? count : count + 1;
}

export function shouldShowRace(status: string, returnedToLobby: boolean) {
  return status === 'racing' && !returnedToLobby;
}
