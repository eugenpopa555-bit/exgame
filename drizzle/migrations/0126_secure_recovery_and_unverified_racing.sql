CREATE OR REPLACE FUNCTION public.consume_password_reset(_id uuid, _secret text, _code text, _hash text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.password_reset_requests%ROWTYPE;
BEGIN
 SELECT * INTO r FROM public.password_reset_requests WHERE id=_id FOR UPDATE;
 IF r.id IS NULL OR r.mode IS DISTINCT FROM 'telegram' OR r.secret_hash IS DISTINCT FROM _secret OR r.status<>'approved' OR r.attempts>=5 OR r.created_at<clock_timestamp()-interval '24 hours' OR r.expires_at IS NULL OR r.expires_at<=clock_timestamp() OR NOT EXISTS(SELECT 1 FROM public.telegram_links WHERE user_id=r.user_id) OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=r.user_id AND NOT banned) THEN RETURN jsonb_build_object('error','expired'); END IF;
 IF r.code_hash IS NULL OR r.code_hash IS DISTINCT FROM _hash THEN UPDATE public.password_reset_requests SET attempts=attempts+1 WHERE id=r.id; RETURN jsonb_build_object('error','bad_code'); END IF;
 UPDATE public.password_reset_requests SET status='used',code=NULL,code_hash=NULL WHERE id=r.id;
 RETURN jsonb_build_object('userId',r.user_id,'uid',r.ff_uid);
END $$;
REVOKE ALL ON FUNCTION public.consume_password_reset(uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consume_password_reset(uuid,text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.support_consume_code(_ticket uuid,_secret text,_code text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT jsonb_build_object('error','identity_required') $$;
REVOKE ALL ON FUNCTION public.support_consume_code(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.support_consume_code(uuid,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.support_issue_code(_ticket uuid,_admin uuid,_code text) RETURNS timestamptz LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT NULL::timestamptz $$;
REVOKE ALL ON FUNCTION public.support_issue_code(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.support_issue_code(uuid,uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.report_racing_prize(_collected integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF; RETURN jsonb_build_object('recorded',false,'test',true,'reason','unverified_score'); END $$;
REVOKE ALL ON FUNCTION public.report_racing_prize(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.report_racing_prize(integer) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.racing_status() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('realPrizes',false,'serverNow',now(),'closed',NOT public.game_is_open('diamond-racing'),'nextAt',CASE WHEN public.game_is_unlimited('diamond-racing') THEN NULL ELSE (SELECT CASE WHEN last_started_at+interval '24 hours'>now() THEN last_started_at+interval '24 hours' END FROM public.racing_attempts WHERE user_id=auth.uid()) END)
$$;
CREATE OR REPLACE FUNCTION public.start_racing_attempt() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); last timestamptz; unl boolean:=public.game_is_unlimited('diamond-racing');
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
 PERFORM 1 FROM public.game_schedules WHERE game='diamond-racing' FOR SHARE;
 IF NOT public.game_is_open('diamond-racing') THEN RETURN jsonb_build_object('allowed',false,'closed',true,'realPrizes',false,'serverNow',now(),'nextAt',NULL); END IF;
 SELECT last_started_at INTO last FROM public.racing_attempts WHERE user_id=uid FOR UPDATE;
 IF NOT unl AND last IS NOT NULL AND last+interval '24 hours'>now() THEN RETURN jsonb_build_object('allowed',false,'realPrizes',false,'serverNow',now(),'nextAt',last+interval '24 hours'); END IF;
 INSERT INTO public.racing_attempts(user_id,last_started_at,real_prizes) VALUES(uid,now(),false) ON CONFLICT(user_id) DO UPDATE SET last_started_at=now(),real_prizes=false;
 RETURN jsonb_build_object('realPrizes',false,'allowed',true,'serverNow',now(),'nextAt',CASE WHEN unl THEN NULL ELSE now()+interval '24 hours' END);
END $$;
REVOKE ALL ON FUNCTION public.racing_status(),public.start_racing_attempt() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.racing_status(),public.start_racing_attempt() TO authenticated,service_role;