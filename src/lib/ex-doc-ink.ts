/**
 * Handwriting on a document page: each stroke keeps its points as fractions of the page
 * (0..1 from the top-left corner), so the same writing fits the screen and the PDF file.
 */
export type InkStroke = { page: number; color: string; width: number; points: number[] };

export const INK_COLORS = ['#111111', '#1d4ed8', '#dc2626'] as const;
/** Line thickness as a fraction of the page width (about 2 points on an A4 page). */
export const INK_WIDTH = 0.0035;
export const INK_STROKES_MAX = 800;
export const INK_POINTS_MAX = 3000;
export const INK_PAGES_MAX = 20;

const unit = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 10_000) / 10_000;

/** A touch position inside a page box of the given size, as page fractions. */
export function inkPoint(x: number, y: number, width: number, height: number): [number, number] {
  if (!(width > 0) || !(height > 0)) return [0, 0];
  return [unit(x / width), unit(y / height)];
}

/** The straight pieces of a stroke in PDF units, whose origin is the bottom-left corner of the page. */
export function inkSegments(stroke: InkStroke, pageWidth: number, pageHeight: number) {
  const at = (index: number) => ({ x: (stroke.points[index * 2] ?? 0) * pageWidth, y: (1 - (stroke.points[index * 2 + 1] ?? 0)) * pageHeight });
  const count = Math.floor(stroke.points.length / 2);
  if (count === 0) return [];
  // A single tap is a dot: a very short line with round ends.
  if (count === 1) { const dot = at(0); return [{ start: dot, end: { x: dot.x + 0.01, y: dot.y } }]; }
  return Array.from({ length: count - 1 }, (_, index) => ({ start: at(index), end: at(index + 1) }));
}

/** A #rrggbb colour as three 0..1 parts; anything else is black. */
export function inkRgb(color: string): [number, number, number] {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (!hex) return [0, 0, 0];
  return [parseInt(hex[1] ?? '0', 16) / 255, parseInt(hex[2] ?? '0', 16) / 255, parseInt(hex[3] ?? '0', 16) / 255];
}
