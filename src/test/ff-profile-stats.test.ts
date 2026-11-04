import { describe, expect, it } from "vitest";
import { ffNum, pct, totals } from "@/lib/ff-profile-stats";

// Real values returned by the provider for the test account (uid 9322162937, region sg).
const solo = { eliminations: 4111, games: 1312, wins: 47, headshots: 1422, knockdowns: null, helpUps: null, top3: null, top5: null, top10: 318, elimsByVehicle: 1, highestMatchElims: 26 };
const duo = { eliminations: 852, games: 444, wins: 18, headshots: 261, knockdowns: 1009, helpUps: 23, top3: null, top5: 120, top10: null, elimsByVehicle: null, highestMatchElims: 33 };
const squad = { eliminations: 1574, games: 477, wins: 53, headshots: 565, knockdowns: 1796, helpUps: 39, top3: 124, top5: null, top10: null, elimsByVehicle: null, highestMatchElims: 33 };

describe("ff profile stats", () => {
  it("TOTAL BR sums the countable fields across Solo, Duo and Squad", () => {
    const t = totals([solo, duo, squad]);
    expect(t.eliminations).toBe(6537);
    expect(t.games).toBe(2233);
    expect(t.wins).toBe(118);
    expect(t.headshots).toBe(2248);
    expect(t.top3).toBe(124);
    expect(t.top5).toBe(120);
    expect(t.top10).toBe(318);
  });

  it("TOTAL BR keeps the best single-match record instead of summing it", () => {
    const t = totals([solo, duo, squad]);
    expect(t.highestMatchElims).toBe(33);
  });

  it("win rate and K/D come from the documented formulas and stay null without games", () => {
    const t = totals([solo, duo, squad]);
    expect(pct(t.wins, t.games)).toBe(5.3);
    expect(pct(t.eliminations, t.games)).toBe(292.7);
    expect(pct(null, 10)).toBeNull();
    expect(pct(10, 0)).toBeNull();
  });

  it("missing values render as a dash, never as zero", () => {
    expect(ffNum(null)).toBe("—");
    expect(ffNum(0)).toBe("0");
  });
});
