export type RoomMembership = {
  room_id: string;
  role: string;
  status: string;
  draughts_rooms: { id: string; status: string } | null;
};

export function isLiveDraughtsRoom(status: string) {
  return status === 'waiting' || status === 'playing';
}

// The caller-scoped history is newest first; prefer a playing seat over spectating.
export function resumableDraughtsRoom(rows: readonly RoomMembership[] | undefined) {
  const accepted = rows?.filter(row => row.status === 'accepted' &&
    row.draughts_rooms?.id === row.room_id && isLiveDraughtsRoom(row.draughts_rooms.status));
  return accepted?.find(row => row.role !== 'spectator') ?? accepted?.[0] ?? null;
}

export type BubblePosition = { x: number; y: number };
export const ROOM_BUBBLE_SIZE = 64;
const MARGIN = 12;
const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));

export function parseBubblePosition(value: string | null): BubblePosition | null {
  try {
    const parsed: unknown = JSON.parse(value ?? 'null');
    if (!parsed || typeof parsed !== 'object' || !('x' in parsed) || !('y' in parsed) ||
      typeof parsed.x !== 'number' || typeof parsed.y !== 'number' ||
      !Number.isFinite(parsed.x) || !Number.isFinite(parsed.y)) return null;
    return { x: clamp(parsed.x, 1), y: clamp(parsed.y, 1) };
  } catch { return null; }
}

export function bubblePixels(position: BubblePosition, width: number, height: number): BubblePosition {
  return {
    x: MARGIN + position.x * Math.max(0, width - ROOM_BUBBLE_SIZE - MARGIN * 2),
    y: MARGIN + position.y * Math.max(0, height - ROOM_BUBBLE_SIZE - MARGIN * 2),
  };
}

export function bubblePosition(x: number, y: number, width: number, height: number): BubblePosition {
  const w = Math.max(1, width - ROOM_BUBBLE_SIZE - MARGIN * 2);
  const h = Math.max(1, height - ROOM_BUBBLE_SIZE - MARGIN * 2);
  return { x: clamp((x - MARGIN) / w, 1), y: clamp((y - MARGIN) / h, 1) };
}