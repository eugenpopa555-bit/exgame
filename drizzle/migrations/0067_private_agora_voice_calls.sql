CREATE TABLE public.voice_calls(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),caller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,status text NOT NULL DEFAULT 'ringing' CHECK(status IN('ringing','accepted','declined','ended','missed')),created_at timestamptz NOT NULL DEFAULT now(),accepted_at timestamptz,ended_at timestamptz,caller_seen timestamptz NOT NULL DEFAULT now(),recipient_seen timestamptz NOT NULL DEFAULT now(),CHECK(caller_id<>recipient_id));
GRANT SELECT ON public.voice_calls TO authenticated; GRANT ALL ON public.voice_calls TO service_role;
ALTER TABLE public.voice_calls ENABLE ROW LEVEL SECURITY;
CREATE POLICY voice_participants ON public.voice_calls FOR SELECT TO authenticated USING(auth.uid() IN(caller_id,recipient_id));
CREATE INDEX voice_caller ON public.voice_calls(caller_id,created_at DESC); CREATE INDEX voice_recipient ON public.voice_calls(recipient_id,created_at DESC);
CREATE OR REPLACE FUNCTION public.voice_call(_action text,_id uuid DEFAULT NULL,_peer uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u uuid:=auth.uid(); c public.voice_calls; p uuid; result jsonb;
BEGIN
IF u IS NULL OR NOT EXISTS(SELECT 1 FROM profiles WHERE id=u AND NOT banned) THEN RAISE EXCEPTION 'Forbidden'; END IF;
IF _action NOT IN('start','poll','accept','decline','end','join') THEN RAISE EXCEPTION 'Invalid action'; END IF;
IF _action='start' THEN
IF _peer IS NULL OR NOT public.dm_allowed(u,_peer) THEN RAISE EXCEPTION 'Forbidden'; END IF;
PERFORM id FROM profiles WHERE id IN(u,_peer) ORDER BY id FOR UPDATE;
UPDATE voice_calls SET status=CASE WHEN status='ringing' THEN 'missed' ELSE 'ended' END,ended_at=now() WHERE (u IN(caller_id,recipient_id) OR _peer IN(caller_id,recipient_id)) AND ((status='ringing' AND created_at<now()-interval '60 seconds') OR (status='accepted' AND least(caller_seen,recipient_seen)<now()-interval '45 seconds'));
IF EXISTS(SELECT 1 FROM voice_calls WHERE status IN('ringing','accepted') AND (u IN(caller_id,recipient_id) OR _peer IN(caller_id,recipient_id))) THEN RAISE EXCEPTION 'Busy'; END IF;
INSERT INTO voice_calls(caller_id,recipient_id) VALUES(u,_peer) RETURNING * INTO c;
ELSE
SELECT * INTO c FROM voice_calls WHERE u IN(caller_id,recipient_id) AND ((_id IS NOT NULL AND id=_id) OR (_id IS NULL AND status IN('ringing','accepted'))) ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
IF c.id IS NULL THEN IF _action='poll' THEN RETURN NULL; END IF; RAISE EXCEPTION 'Forbidden'; END IF;
p:=CASE WHEN u=c.caller_id THEN c.recipient_id ELSE c.caller_id END;
IF c.status IN('ringing','accepted') AND ((c.status='ringing' AND c.created_at<now()-interval '60 seconds') OR (c.status='accepted' AND least(c.caller_seen,c.recipient_seen)<now()-interval '45 seconds') OR NOT public.dm_allowed(c.caller_id,c.recipient_id) OR EXISTS(SELECT 1 FROM profiles WHERE id IN(c.caller_id,c.recipient_id) AND banned)) THEN UPDATE voice_calls SET status=CASE WHEN status='ringing' THEN 'missed' ELSE 'ended' END,ended_at=now() WHERE id=c.id RETURNING * INTO c; END IF;
IF _action IN('accept','decline') THEN
IF u<>c.recipient_id OR c.status<>'ringing' THEN RAISE EXCEPTION 'Forbidden'; END IF;
UPDATE voice_calls SET status=CASE WHEN _action='accept' THEN 'accepted' ELSE 'declined' END,accepted_at=CASE WHEN _action='accept' THEN now() END,ended_at=CASE WHEN _action='decline' THEN now() END,caller_seen=now(),recipient_seen=now() WHERE id=c.id RETURNING * INTO c;
ELSIF _action='end' AND c.status IN('ringing','accepted') THEN UPDATE voice_calls SET status='ended',ended_at=now() WHERE id=c.id RETURNING * INTO c;
ELSIF _action='join' AND c.status<>'accepted' THEN RAISE EXCEPTION 'Call ended';
END IF;
IF c.status IN('ringing','accepted') THEN UPDATE voice_calls SET caller_seen=CASE WHEN caller_id=u THEN now() ELSE caller_seen END,recipient_seen=CASE WHEN recipient_id=u THEN now() ELSE recipient_seen END WHERE id=c.id RETURNING * INTO c; END IF;
END IF;
p:=CASE WHEN u=c.caller_id THEN c.recipient_id ELSE c.caller_id END;
SELECT jsonb_build_object('id',c.id,'callerId',c.caller_id,'recipientId',c.recipient_id,'status',c.status,'acceptedAt',c.accepted_at,'createdAt',c.created_at,'peerId',p,'nickname',ff_nickname,'avatar',avatar_url) INTO result FROM profiles WHERE id=p;
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.voice_call(text,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.voice_call(text,uuid,uuid) TO authenticated;