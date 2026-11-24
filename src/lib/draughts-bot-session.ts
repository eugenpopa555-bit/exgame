import { z } from 'zod';
import { initialDraughts, type DraughtsState } from './draughts-rules';

const side = z.enum(['white', 'black']);
const square = z.number().int().min(0).max(63);
export const draughtsPracticeStateSchema = z.object({
  pieces: z.array(z.object({ x: z.number().int().min(0).max(7), y: z.number().int().min(0).max(7), side, king: z.boolean() })).max(24),
  turn: side, forced: square.nullable(), captured: z.array(square).max(12), quiet: z.number().int().min(0).max(30),
  repetitions: z.array(z.string().max(240)).max(100), winner: z.enum(['white', 'black', 'draw']).nullable(),
});
export type BotSession = { state: DraughtsState; started: boolean; whiteMs: number; blackMs: number };
const schema = z.object({ state: draughtsPracticeStateSchema, started: z.boolean(), whiteMs: z.number().min(0).max(600000), blackMs: z.number().min(0).max(600000) });
export const newBotSession = (): BotSession => ({ state: initialDraughts(), started: false, whiteMs: 600000, blackMs: 600000 });
export const botSessionKey = (userId: string) => `exg-draughts-robot:${userId}`;
export function parseBotSession(raw: string | null): BotSession | null {
  if (!raw) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const squares = parsed.data.state.pieces.map(p => p.y * 8 + p.x);
    if (new Set(squares).size !== squares.length || parsed.data.state.pieces.some(p => (p.x + p.y) % 2 === 0)) return null;
    return parsed.data;
  } catch { return null; }
}