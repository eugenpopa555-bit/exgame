import { describe, expect, it } from "vitest";
import { estimateProfit, SHOP_PAYMENTS_ENABLED } from "@/lib/shop";
import { readFileSync } from "node:fs";

describe("shop", () => {
  it("payments stay off until checkout and delivery exist", () => {
    expect(SHOP_PAYMENTS_ENABLED).toBe(false);
  });
  it.each([
    ["cis-110", "0.84"], ["cis-341", "2.51"], ["cis-572", "4.20"],
    ["cis-1166", "8.40"], ["cis-2398", "16.79"], ["cis-6160", "41.97"],
  ])("stores the confirmed USD cents for %s", (sku, amount) => {
    const sql = readFileSync("drizzle/migrations/0022_shop_usd_retail_prices.sql", "utf8");
    expect(sql).toContain(`WHEN '${sku}' THEN ${amount}`);
  });
  it("profit = price − converted cost − fee", () => {
    expect(estimateProfit(2, 0.84, 0.9, 2.9, 0.25)).toEqual({ gross: 1.24, net: 0.94 });
  });
  it.each([
    ["cis-110", "1.29"], ["cis-341", "2.99"], ["cis-572", "4.79"],
    ["cis-1166", "9.49"], ["cis-2398", "18.99"], ["cis-6160", "46.99"],
  ])("applies a modest retail markup for %s", (sku, amount) => {
    const sql = readFileSync("src/lib/shop-retail-prices.sql", "utf8");
    expect(sql).toContain(`WHEN '${sku}' THEN ${amount}`);
  });
});
