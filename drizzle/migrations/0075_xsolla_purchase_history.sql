ALTER TABLE public.xsolla_orders ADD COLUMN product_name text, ADD COLUMN product_image_path text, ADD COLUMN recipient_region text, ADD COLUMN payment_method text, ADD COLUMN receipt_url text;
UPDATE public.xsolla_orders o SET product_name=p.name, product_image_path=p.image_path, recipient_region=p.region FROM public.shop_products p WHERE p.id=o.product_id;
CREATE POLICY "Superadmin orders readable" ON public.xsolla_orders FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'superadmin'));
ALTER TABLE public.xsolla_orders ADD CONSTRAINT xsolla_sandbox_no_delivery CHECK (NOT sandbox OR delivery_status='not_applicable');
CREATE INDEX xsolla_orders_created_idx ON public.xsolla_orders(created_at DESC,id DESC);
ALTER PUBLICATION supabase_realtime ADD TABLE public.xsolla_orders;