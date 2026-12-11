/** A deliberate horizontal drag toggles the photo's full-screen state; scrolling does not. */
export function isChatPhotoSwipe(dx: number, dy: number) {
  return Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.25;
}

export const SWIPE_REPLY_MAX = 72;
const SWIPE_REPLY_AT = 56;

/** A message follows the finger only towards the middle of the chat: theirs to the right, mine to the left. */
export function swipeReplyOffset(dx: number, mine: boolean) {
  const toward = mine ? -dx : dx;
  if (toward <= 0) return 0;
  const d = Math.min(SWIPE_REPLY_MAX, toward);
  return mine ? -d : d;
}

/** Lifting the finger after a deliberate drag in the message's own direction starts a reply. */
export function isSwipeReply(dx: number, dy: number, mine: boolean) {
  return (mine ? -dx : dx) >= SWIPE_REPLY_AT && Math.abs(dx) > Math.abs(dy) * 1.25;
}

/** Small line above a reply, as in "You replied to yourself". */
export function replyLabel(ru: boolean, mine: boolean, quotedMine: boolean, quotedName: string) {
  if (mine) return quotedMine ? (ru ? "Вы ответили себе" : "Ți-ai răspuns ție") : (ru ? `Вы ответили ${quotedName}` : `I-ai răspuns lui ${quotedName}`);
  return quotedMine ? (ru ? "Ответ вам" : "Ți-a răspuns ție") : (ru ? `Ответ для ${quotedName}` : `A răspuns lui ${quotedName}`);
}
