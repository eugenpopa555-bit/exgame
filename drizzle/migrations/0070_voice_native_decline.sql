CREATE FUNCTION public.voice_native_decline(_call uuid,_user uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n int;
BEGIN
UPDATE public.voice_calls SET status='declined',ended_at=now(),recipient_seen=now() WHERE id=_call AND recipient_id=_user AND status='ringing';
GET DIAGNOSTICS n=ROW_COUNT; RETURN n>0;
END $$;
REVOKE ALL ON FUNCTION public.voice_native_decline(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.voice_native_decline(uuid,uuid) TO service_role;