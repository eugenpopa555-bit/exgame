CREATE TABLE public.information_categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK (length(trim(name)) > 0),
 sort integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.information_categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.information_categories TO authenticated;
GRANT ALL ON public.information_categories TO service_role;
ALTER TABLE public.information_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public information categories" ON public.information_categories FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Superadmin manages information categories" ON public.information_categories FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'superadmin')) WITH CHECK (public.has_role(auth.uid(), 'superadmin'));
ALTER TABLE public.sponsors ADD COLUMN category_id uuid REFERENCES public.information_categories(id) ON DELETE RESTRICT;
CREATE INDEX sponsors_category_id_idx ON public.sponsors(category_id);
INSERT INTO public.information_categories (name) SELECT 'Sponsori' WHERE EXISTS (SELECT 1 FROM public.sponsors);
UPDATE public.sponsors SET category_id = (SELECT id FROM public.information_categories WHERE name = 'Sponsori' ORDER BY created_at LIMIT 1) WHERE category_id IS NULL;