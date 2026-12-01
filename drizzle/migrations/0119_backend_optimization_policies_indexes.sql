DO $do$
DECLARE r record; q text; w text; s text; nq text; nw text;
BEGIN
  FOR r IN SELECT schemaname, tablename, policyname, qual, with_check FROM pg_policies WHERE schemaname = 'public' LOOP
    q := regexp_replace(r.qual, '(?<!SELECT )auth\.uid\(\)', '(SELECT auth.uid())', 'g');
    w := regexp_replace(r.with_check, '(?<!SELECT )auth\.uid\(\)', '(SELECT auth.uid())', 'g');
    IF q IS DISTINCT FROM r.qual OR w IS DISTINCT FROM r.with_check THEN
      s := format('ALTER POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
      IF q IS NOT NULL THEN s := s || ' USING (' || q || ')'; END IF;
      IF w IS NOT NULL THEN s := s || ' WITH CHECK (' || w || ')'; END IF;
      EXECUTE s;
      SELECT p.qual, p.with_check INTO nq, nw FROM pg_policies p
        WHERE p.schemaname = r.schemaname AND p.tablename = r.tablename AND p.policyname = r.policyname;
      IF regexp_replace(nq, '\( SELECT auth\.uid\(\) AS uid\)', 'auth.uid()', 'g') IS DISTINCT FROM regexp_replace(r.qual, '\( SELECT auth\.uid\(\) AS uid\)', 'auth.uid()', 'g')
         OR regexp_replace(nw, '\( SELECT auth\.uid\(\) AS uid\)', 'auth.uid()', 'g') IS DISTINCT FROM regexp_replace(r.with_check, '\( SELECT auth\.uid\(\) AS uid\)', 'auth.uid()', 'g') THEN
        RAISE EXCEPTION 'Policy % on % would change meaning', r.policyname, r.tablename;
      END IF;
    END IF;
  END LOOP;
END
$do$;

CREATE INDEX IF NOT EXISTS activity_audit_claim_id_idx ON public.activity_audit (claim_id);
CREATE INDEX IF NOT EXISTS chat_preferences_peer_id_idx ON public.chat_preferences (peer_id);
CREATE INDEX IF NOT EXISTS chat_reports_reporter_id_idx ON public.chat_reports (reporter_id);
CREATE INDEX IF NOT EXISTS chat_reports_target_id_idx ON public.chat_reports (target_id);
CREATE INDEX IF NOT EXISTS clan_invites_clan_id_idx ON public.clan_invites (clan_id);
CREATE INDEX IF NOT EXISTS clan_message_likes_user_id_idx ON public.clan_message_likes (user_id);
CREATE INDEX IF NOT EXISTS direct_message_likes_user_id_idx ON public.direct_message_likes (user_id);
CREATE INDEX IF NOT EXISTS direct_messages_reply_to_idx ON public.direct_messages (reply_to);
CREATE INDEX IF NOT EXISTS draughts_robot_matches_prize_id_idx ON public.draughts_robot_matches (prize_id);
CREATE INDEX IF NOT EXISTS guild_join_intents_clan_id_idx ON public.guild_join_intents (clan_id);
CREATE INDEX IF NOT EXISTS kw_participants_clan_id_idx ON public.kw_participants (clan_id);
CREATE INDEX IF NOT EXISTS message_reports_message_id_idx ON public.message_reports (message_id);
CREATE INDEX IF NOT EXISTS messages_reply_to_idx ON public.messages (reply_to);
CREATE INDEX IF NOT EXISTS music_playlist_updated_by_idx ON public.music_playlist (updated_by);
CREATE INDEX IF NOT EXISTS notifications_actor_id_idx ON public.notifications (actor_id);
CREATE INDEX IF NOT EXISTS notifications_clan_id_idx ON public.notifications (clan_id);
CREATE INDEX IF NOT EXISTS notifications_friendship_id_idx ON public.notifications (friendship_id);
CREATE INDEX IF NOT EXISTS notifications_race_room_id_idx ON public.notifications (race_room_id);
CREATE INDEX IF NOT EXISTS notifications_social_item_id_idx ON public.notifications (social_item_id);
CREATE INDEX IF NOT EXISTS push_deliveries_social_notification_id_idx ON public.push_deliveries (social_notification_id);
CREATE INDEX IF NOT EXISTS push_deliveries_token_idx ON public.push_deliveries (token);
CREATE INDEX IF NOT EXISTS push_deliveries_voice_call_id_idx ON public.push_deliveries (voice_call_id);
CREATE INDEX IF NOT EXISTS race_messages_user_id_idx ON public.race_messages (user_id);
CREATE INDEX IF NOT EXISTS race_results_winner_id_idx ON public.race_results (winner_id);
CREATE INDEX IF NOT EXISTS race_rooms_host_id_idx ON public.race_rooms (host_id);
CREATE INDEX IF NOT EXISTS social_alert_events_actor_id_idx ON public.social_alert_events (actor_id);
CREATE INDEX IF NOT EXISTS social_alert_events_recipient_id_idx ON public.social_alert_events (recipient_id);
CREATE INDEX IF NOT EXISTS social_blocks_blocked_id_idx ON public.social_blocks (blocked_id);
CREATE INDEX IF NOT EXISTS social_comment_likes_user_id_idx ON public.social_comment_likes (user_id);
CREATE INDEX IF NOT EXISTS social_reports_user_id_idx ON public.social_reports (user_id);
CREATE INDEX IF NOT EXISTS social_story_views_viewer_id_idx ON public.social_story_views (viewer_id);
CREATE INDEX IF NOT EXISTS telegram_deliveries_missed_call_id_idx ON public.telegram_deliveries (missed_call_id);
CREATE INDEX IF NOT EXISTS telegram_deliveries_race_result_id_idx ON public.telegram_deliveries (race_result_id);
CREATE INDEX IF NOT EXISTS telegram_deliveries_war_id_idx ON public.telegram_deliveries (war_id);
CREATE INDEX IF NOT EXISTS wheel_prize_slots_winner_id_idx ON public.wheel_prize_slots (winner_id);
CREATE INDEX IF NOT EXISTS winners_clan_id_idx ON public.winners (clan_id);
CREATE INDEX IF NOT EXISTS winners_round_id_idx ON public.winners (round_id);

REVOKE EXECUTE ON FUNCTION public.handle_new_user(), public.guard_message(), public.draughts_ring(), public.draughts_heartbeat_guard() FROM PUBLIC, anon, authenticated;