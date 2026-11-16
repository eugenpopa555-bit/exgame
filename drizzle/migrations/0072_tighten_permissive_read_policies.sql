DROP POLICY IF EXISTS "Signed-in players read social links" ON public.player_socials;
CREATE POLICY "Owners read own social link" ON public.player_socials FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "rounds public" ON public.rounds;
CREATE POLICY "rounds signed in" ON public.rounds FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "settings public" ON public.site_settings;
CREATE POLICY "settings signed in" ON public.site_settings FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "reward_controls_read" ON public.game_reward_controls;
CREATE POLICY "reward_controls_read" ON public.game_reward_controls FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Public information categories" ON public.information_categories;
CREATE POLICY "Signed-in information categories" ON public.information_categories FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "wars readable" ON public.clan_wars;
CREATE POLICY "wars readable" ON public.clan_wars FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "sponsors readable" ON public.sponsors;
CREATE POLICY "sponsors readable" ON public.sponsors FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);