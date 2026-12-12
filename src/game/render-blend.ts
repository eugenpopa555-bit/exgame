/**
 * The rules of the score games advance in fixed 1/60 s steps, which the server replays, so they can
 * never run faster. To use a 90, 120 or 144 Hz screen, only the picture is blended between the last
 * two steps: the rules, inputs, score and recording are untouched.
 */
type NumericKey<T> = { [K in keyof T]-?: T[K] extends number ? K : never }[keyof T];

/** Frame-rate independent easing: the same motion per 1/60 s whatever the screen refresh rate. */
export const ease = (perStep: number, steps: number) => 1 - Math.pow(1 - perStep, steps);

export function createRenderBlend<T extends object>(fields: readonly NumericKey<T>[], limit = 120, limits: Partial<Record<NumericKey<T>, number>> = {}) {
  const before = new Map<NumericKey<T>, number>();
  let live = false;
  return {
    /** Call right before every rules step. */
    mark(s: T) { for (const f of fields) before.set(f, s[f] as number); live = true; },
    /** Call while the rules are not being stepped (start screen, pause, result). */
    rest() { live = false; },
    /** The state as it looks `alpha` (0..1) of the way from the previous step to the current one. */
    view(s: T, alpha: number): T {
      if (!live) return s;
      const a = alpha > 1 ? 1 : alpha > 0 ? alpha : 0;
      const shown = { ...s } as Record<PropertyKey, unknown>;
      for (const f of fields) {
        const to = s[f] as number, from = before.get(f) ?? to;
        // A wrap around the screen edge or a respawn is a jump, not a movement to blend.
        shown[f as PropertyKey] = Math.abs(to - from) > (limits[f] ?? limit) ? to : from + (to - from) * a;
      }
      return shown as T;
    },
  };
}
