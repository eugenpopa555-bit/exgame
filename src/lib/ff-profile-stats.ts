// Pure helpers for the Free Fire profile stats display (no React, no server imports).
export type ModeStats = {
  eliminations: number | null; games: number | null; wins: number | null; headshots: number | null;
  knockdowns: number | null; helpUps: number | null; top3: number | null; top5: number | null;
  top10: number | null; elimsByVehicle: number | null; highestMatchElims: number | null;
};

export const ffNum = (v: number | null | undefined) => (v === null || v === undefined ? "—" : String(v));

export const pct = (a: number | null, b: number | null) =>
  a === null || b === null || !b ? null : Math.round((a / b) * 1000) / 10;

const sum = (xs: (number | null)[]) => (xs.every((x) => x === null) ? null : xs.reduce<number>((a, x) => a + (x ?? 0), 0));

/** TOTAL BR: sums Solo+Duo+Squad only for fields that add up without double counting. */
export function totals(modes: ModeStats[]): ModeStats {
  return {
    eliminations: sum(modes.map((m) => m.eliminations)),
    games: sum(modes.map((m) => m.games)),
    wins: sum(modes.map((m) => m.wins)),
    headshots: sum(modes.map((m) => m.headshots)),
    knockdowns: sum(modes.map((m) => m.knockdowns)),
    helpUps: sum(modes.map((m) => m.helpUps)),
    top3: sum(modes.map((m) => m.top3)),
    top5: sum(modes.map((m) => m.top5)),
    top10: sum(modes.map((m) => m.top10)),
    elimsByVehicle: sum(modes.map((m) => m.elimsByVehicle)),
    // A "record" cannot be summed — keep the best value across modes instead.
    highestMatchElims: (modes.map((m) => m.highestMatchElims).filter((x) => x !== null) as number[]).sort((a, b) => b - a)[0] ?? null,
  };
}
