import { describe, expect, it } from "vitest";
import { shopPricing } from "@/lib/shop-pricing";

describe("first paid purchase promotion", () => {
  it.each([
    [110, 1.29, 0.84], [341, 2.99, 2.51], [572, 4.79, 4.20],
    [1166, 9.49, 8.40], [2398, 18.99, 16.79], [6160, 46.99, 41.97],
  ])("offers the photograph price for %s diamonds then restores retail", (diamonds, regular, first) => {
    expect(shopPricing(diamonds, regular, false)).toEqual({ price: first, original: regular });
    expect(shopPricing(diamonds, regular, true)).toEqual({ price: regular, original: null });
  });
  it("does not invent a promotion for another package", () => {
    expect(shopPricing(999, 12, false)).toEqual({ price: 12, original: null });
  });
  it("does not increase a lower administrator price or invent a missing price", () => {
    expect(shopPricing(110, 0.50, false)).toEqual({ price: 0.50, original: null });
    expect(shopPricing(110, null, false)).toEqual({ price: null, original: null });
  });
});