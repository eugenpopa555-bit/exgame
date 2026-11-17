CREATE TABLE public.xsolla_orders(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 product_id uuid NOT NULL,
 diamonds int NOT NULL,
 recipient_uid text NOT NULL CHECK (recipient_uid ~ '^\d{5,15}$'),
 amount numeric(10,2) NOT NULL CHECK (amount > 0),
 currency text NOT NULL DEFAULT 'USD',
 sandbox boolean NOT NULL DEFAULT true,
 status text NOT NULL DEFAULT 'created' CHECK (status IN ('created','paid','refunded','cancelled','failed')),
 xsolla_order_id bigint,
 xsolla_transaction_id bigint UNIQUE,
 delivery_status text NOT NULL DEFAULT 'not_applicable' CHECK (delivery_status IN ('not_applicable','pending','delivered','failed')),
 paid_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.xsolla_orders TO authenticated;
GRANT ALL ON public.xsolla_orders TO service_role;
ALTER TABLE public.xsolla_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own orders readable" ON public.xsolla_orders FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX xsolla_orders_user_idx ON public.xsolla_orders(user_id, created_at DESC);