import { describe, expect, it } from "vitest";
import { estimateProfit, SHOP_PAYMENTS_ENABLED } from "@/lib/shop";

describe("shop", () => {
  it("payments stay off until Stripe keys and delivery exist", () => {
    expect(SHOP_PAYMENTS_ENABLED).toBe(false);
  });
  it("profit = price − converted cost − fee", () => {
    expect(estimateProfit(2, 0.84, 0.9, 2.9, 0.25)).toEqual({ gross: 1.24, net: 0.94 });
  });
});
