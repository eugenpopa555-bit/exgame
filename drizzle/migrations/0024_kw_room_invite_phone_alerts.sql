CREATE OR REPLACE FUNCTION public.notify_kw_room_invitation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.status='invited' AND (TG_OP='INSERT' OR NEW.created_at IS DISTINCT FROM OLD.created_at) THEN
  INSERT INTO public.notifications(user_id,type,war_id,clan_id,actor_name)
  VALUES(NEW.user_id,'kw_room_invite',NEW.war_id,NEW.clan_id,NEW.nickname);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_kw_room_invitation() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER kw_room_invitation_phone AFTER INSERT OR UPDATE ON public.kw_participants FOR EACH ROW EXECUTE FUNCTION public.notify_kw_room_invitation();