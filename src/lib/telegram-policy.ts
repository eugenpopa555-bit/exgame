import { z } from 'zod';

export const telegramUpdate = z.object({
  update_id: z.number().int().nonnegative(),
  message: z.object({
    text: z.string().max(256).optional(),
    chat: z.object({ id: z.number().int().positive(), type: z.literal('private') }),
    from: z.object({ id: z.number().int().positive(), is_bot: z.literal(false) }),
  }).optional(),
});
export function telegramStartToken(text: string | undefined) {
  return text?.match(/^\/start(?:@EX_FFBOT)? ([a-f0-9]{64})$/)?.[1] ?? null;
}
export function confirmedKwResult(from: string | null, to: string | null, ready: boolean) {
  if (!ready) return null;
  if (from === 'win' && to === 'loss') return 'from';
  if (from === 'loss' && to === 'win') return 'to';
  return null;
}