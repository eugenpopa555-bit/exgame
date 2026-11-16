/** Opening a lobby is independent of accepting the clan-war challenge. */
export function kwPlusAction(isApprovedLeader: boolean): 'accept' | 'chat' {
  return isApprovedLeader ? 'accept' : 'chat';
}