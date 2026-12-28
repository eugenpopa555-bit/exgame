CREATE OR REPLACE FUNCTION public.exai_calendar_materialize(_owner uuid DEFAULT NULL) RETURNS integer LANGUAGE plpgsql SET search_path=public AS $$ DECLARE e public.exai_calendar_events; candidate timestamptz; idx integer; oid uuid; n integer:=0; steps integer; BEGIN
FOR e IN SELECT * FROM public.exai_calendar_events WHERE next_at - make_interval(mins=>lead_minutes) <= now() AND (_owner IS NULL OR account_id=_owner) ORDER BY next_at LIMIT 50 FOR UPDATE SKIP LOCKED LOOP
candidate:=e.next_at; idx:=e.occurrence_index;
FOR steps IN 1..10000 LOOP
EXIT WHEN candidate IS NULL OR candidate-make_interval(mins=>e.lead_minutes)>now();
IF e.repeat='none' OR candidate>=now()-interval '1 day' THEN
INSERT INTO public.exai_calendar_occurrences(event_id,revision,starts_at,popup_at) VALUES(e.id,e.revision,candidate,candidate) ON CONFLICT(event_id,revision,starts_at) DO UPDATE SET event_id=excluded.event_id RETURNING id INTO oid;
INSERT INTO public.exai_calendar_deliveries(occurrence_id,device_id,available_at) SELECT oid,id,candidate-make_interval(mins=>e.lead_minutes) FROM public.exai_calendar_devices WHERE account_id=e.account_id ON CONFLICT DO NOTHING; n:=n+1;
END IF;
IF e.repeat='none' THEN candidate:=NULL; EXIT; END IF;
idx:=idx+1; candidate:=(e.starts_local + CASE e.repeat WHEN 'daily' THEN make_interval(days=>idx) WHEN 'weekly' THEN make_interval(days=>idx*7) WHEN 'monthly' THEN make_interval(months=>idx) WHEN 'yearly' THEN make_interval(years=>idx) END) AT TIME ZONE e.timezone;
END LOOP;
UPDATE public.exai_calendar_events SET next_at=candidate,occurrence_index=idx WHERE id=e.id;
END LOOP; RETURN n; END $$;