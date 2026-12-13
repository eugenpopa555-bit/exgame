-- Badges of other players reach the app only through the ffProfile server projection.
DROP POLICY "Signed-in players read profile badges" ON public.player_badges;
CREATE POLICY "Players read their own badges" ON public.player_badges FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));