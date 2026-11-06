CREATE TABLE public.shop_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text NOT NULL UNIQUE,
  name text NOT NULL,
  diamonds integer NOT NULL,
  region text NOT NULL DEFAULT 'CIS',
  supplier_cost_usd numeric(10,2) NOT NULL,
  price_eur numeric(10,2),
  image_path text,
  available boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  sort integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.shop_products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.shop_products TO authenticated;
GRANT ALL ON public.shop_products TO service_role;
ALTER TABLE public.shop_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Active products are public" ON public.shop_products FOR SELECT TO anon, authenticated USING (active OR public.has_role(auth.uid(), 'superadmin'));
CREATE POLICY "Admins manage products" ON public.shop_products FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'superadmin')) WITH CHECK (public.has_role(auth.uid(), 'superadmin'));
INSERT INTO public.shop_products (sku, name, diamonds, supplier_cost_usd, sort) VALUES
 ('cis-110','110 Diamante',110,0.84,1),
 ('cis-341','341 Diamante',341,2.51,2),
 ('cis-572','572 Diamante',572,4.20,3),
 ('cis-1166','1166 Diamante',1166,8.40,4),
 ('cis-2398','2398 Diamante',2398,16.79,5),
 ('cis-6160','6160 Diamante',6160,41.97,6);
COMMENT ON COLUMN public.shop_products.sku IS 'Internal SKU; replace with real Nexus SKU when the supplier API is connected.';