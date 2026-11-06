UPDATE public.shop_products
SET price_usd = CASE sku
  WHEN 'cis-110' THEN 1.29
  WHEN 'cis-341' THEN 2.99
  WHEN 'cis-572' THEN 4.79
  WHEN 'cis-1166' THEN 9.49
  WHEN 'cis-2398' THEN 18.99
  WHEN 'cis-6160' THEN 46.99
END
WHERE sku IN ('cis-110','cis-341','cis-572','cis-1166','cis-2398','cis-6160');