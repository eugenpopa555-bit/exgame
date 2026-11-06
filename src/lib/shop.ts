import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type ShopProduct = Database["public"]["Tables"]["shop_products"]["Row"];

/** Payments stay off until checkout and a verified delivery method exist. */
export const SHOP_PAYMENTS_ENABLED = false;

export function useShopProducts(all = false) {
  return useQuery({
    queryKey: ["shop-products", all],
    queryFn: async () => {
      let q = supabase.from("shop_products").select("*").order("sort");
      if (!all) q = q.eq("active", true);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Estimated profit in EUR: price − supplier cost converted − card fee (pct + fixed). */
export function estimateProfit(priceEur: number, costUsd: number, usdToEur: number, feePct: number, feeFixed: number) {
  const cost = costUsd * usdToEur;
  const fee = priceEur * (feePct / 100) + feeFixed;
  return { gross: +(priceEur - cost).toFixed(2), net: +(priceEur - cost - fee).toFixed(2) };
}

export const eur = (v: number | null | undefined) => (v == null ? "—" : `€${Number(v).toFixed(2)}`);
export const usd = (v: number | null | undefined) => (v == null ? "—" : `$${Number(v).toFixed(2)}`);
