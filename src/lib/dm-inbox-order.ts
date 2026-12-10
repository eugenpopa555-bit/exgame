type Conversation = { peer_id: string; unread: number | string; last_at: string | null; last_mine?: boolean | null };

const time = (value: string | null) => value ? Date.parse(value) || 0 : 0;

/** The newest outgoing conversation leads; otherwise unread senders, then favorites, lead read chats. */
export function compareInbox(a: Conversation, b: Conversation, favorites: ReadonlySet<string>): number {
  const aTime = time(a.last_at);
  const bTime = time(b.last_at);
  if (a.last_mine && b.last_mine && aTime !== bTime) return bTime - aTime;
  if (a.last_mine && !b.last_mine && aTime >= bTime) return -1;
  if (b.last_mine && !a.last_mine && bTime >= aTime) return 1;

  const aUnread = Number(a.unread) > 0;
  const bUnread = Number(b.unread) > 0;
  if (aUnread !== bUnread) return aUnread ? -1 : 1;
  if (!aUnread) {
    const favoriteOrder = Number(favorites.has(b.peer_id)) - Number(favorites.has(a.peer_id));
    if (favoriteOrder) return favoriteOrder;
  }
  return bTime - aTime;
}
