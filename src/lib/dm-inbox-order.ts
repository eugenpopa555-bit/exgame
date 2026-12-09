type Conversation = { peer_id: string; unread: number | string; last_at: string | null };

/** Unread senders take priority over pinned, already-read conversations. */
export function compareInbox(a: Conversation, b: Conversation, favorites: ReadonlySet<string>): number {
  const aUnread = Number(a.unread) > 0;
  const bUnread = Number(b.unread) > 0;
  if (aUnread !== bUnread) return aUnread ? -1 : 1;
  if (!aUnread) {
    const favoriteOrder = Number(favorites.has(b.peer_id)) - Number(favorites.has(a.peer_id));
    if (favoriteOrder) return favoriteOrder;
  }
  const time = (value: string | null) => value ? Date.parse(value) || 0 : 0;
  return time(b.last_at) - time(a.last_at);
}