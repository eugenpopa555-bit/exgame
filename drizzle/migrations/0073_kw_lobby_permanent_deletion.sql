ALTER TABLE public.clan_wars ADD COLUMN lobby_deleted_at timestamptz;
CREATE OR REPLACE FUNCTION public.kw_lobby_can_close(_war uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.clan_wars w JOIN public.profiles p ON p.id=auth.uid() AND NOT p.banned WHERE w.id=_war AND w.lobby_deleted_at IS NULL AND (w.requested_by=auth.uid() OR public.is_clan_leader(w.from_clan_id,auth.uid()))) $$;
CREATE OR REPLACE FUNCTION public.kw_lobby_delete(_war uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE w record; BEGIN
 SELECT * INTO w FROM public.clan_wars WHERE id=_war FOR UPDATE;
 IF w.id IS NULL OR auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND NOT banned) OR NOT (coalesce(w.requested_by=auth.uid(),false) OR public.is_clan_leader(w.from_clan_id,auth.uid())) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF w.lobby_deleted_at IS NOT NULL THEN RETURN; END IF;
 IF NOT w.lobby_closed OR w.status <> 'open' THEN RAISE EXCEPTION 'Not deletable'; END IF;
 UPDATE public.clan_wars SET status='cancelled',closed_at=now(),lobby_deleted_at=now() WHERE id=_war;
 DELETE FROM public.kw_lobby_messages WHERE war_id=_war;
 END $$;
REVOKE ALL ON FUNCTION public.kw_lobby_delete(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.kw_lobby_delete(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.kw_lobby_set_closed(_war uuid,_closed boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 PERFORM id FROM public.clan_wars WHERE id=_war FOR UPDATE;
 IF NOT public.kw_lobby_can_close(_war) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 UPDATE public.clan_wars SET lobby_closed=_closed WHERE id=_war AND status='open' AND lobby_deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Closed'; END IF; END $$;
CREATE OR REPLACE FUNCTION public.guard_kw_lobby_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 PERFORM id FROM public.clan_wars WHERE id=NEW.war_id AND status='open' AND NOT lobby_closed AND lobby_deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Closed'; END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.guard_kw_lobby_message() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_kw_lobby_message BEFORE INSERT ON public.kw_lobby_messages FOR EACH ROW EXECUTE FUNCTION public.guard_kw_lobby_message();
NOTIFY pgrst,'reload schema';