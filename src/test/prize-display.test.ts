import { describe, expect, it } from "vitest";
import { HOME_PRIZE_PLACES } from "../lib/prize-display";

describe("home prize amounts", () => {
  it("awards 1000 diamonds to first place", () => {
    expect(HOME_PRIZE_PLACES.find((prize) => prize.place === 1)?.diamonds).toBe(1000);
  });
  it("awards 500 diamonds to second place", () => {
    expect(HOME_PRIZE_PLACES.find((prize) => prize.place === 2)?.diamonds).toBe(500);
  });
  it("awards 500 diamonds to third place", () => {
    expect(HOME_PRIZE_PLACES.find((prize) => prize.place === 3)?.diamonds).toBe(500);
  });
});