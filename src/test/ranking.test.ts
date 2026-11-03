import { describe, expect, it } from "vitest";
import { aheadFilter, nextPositionProgress, RANK_PAGE_SIZE, verifiedRanking } from "../lib/ranking";

describe("real tournament ranking", () => {
  it("includes only approved clans with verified real points", () => {
    const row = { id: "a", status: "approved", points_status: "verified", points: 10 };
    expect(verifiedRanking([row, { ...row, id: "b", status: "pending", points: 99 }, { ...row, id: "c", points_status: "unavailable" }, { ...row, id: "d", points: null }]).map(x => x.id)).toEqual(["a"]);
  });
  it("orders descending with deterministic ties", () => {
    const row = { status: "approved", points_status: "verified" };
    expect(verifiedRanking([{ ...row, id: "b", points: 20 }, { ...row, id: "a", points: 20 }, { ...row, id: "c", points: 30 }]).map(x => x.id)).toEqual(["c", "a", "b"]);
  });
  it("uses the immediately higher clan, not the leader, for progress", () => {
    expect(nextPositionProgress(12430, 15000)).toEqual({ percent: 12430 / 15000 * 100, gap: 2570 });
  });
  it("calculates rank even beyond a loaded page of 30 clans", () => {
    expect(RANK_PAGE_SIZE).toBe(30);
    expect(aheadFilter({ id: "abc", points: 12430 })).toBe("points.gt.12430,and(points.eq.12430,id.lt.abc)");
  });
  it("does not divide by zero for tied zero scores", () => {
    expect(nextPositionProgress(0, 0)).toEqual({ percent: 100, gap: 0 });
  });
});