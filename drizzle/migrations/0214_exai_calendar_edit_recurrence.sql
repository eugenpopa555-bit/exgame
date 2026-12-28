CREATE FUNCTION public.exai_calendar_edit(_owner uuid,_id uuid,_revision integer,_draft jsonb) RETURNS SETOF public.exai_calendar_events LANGUAGE plpgsql SET search_path=public AS $$ DECLARE e public.exai_calendar_events; st timestamp; z text; r text; lead integer; schedule_changed boolean; nxt timestamptz; idx integer:=0; local_now timestamp; BEGIN
SELECT * INTO e FROM public.exai_calendar_events WHERE id=_id AND account_id=_owner AND revision=_revision FOR UPDATE; IF NOT FOUND THEN RETURN; END IF;
st:=(_draft->>'starts_local')::timestamp; z:=_draft->>'timezone'; r:=_draft->>'repeat'; lead:=(_draft->>'lead_minutes')::integer;
schedule_changed:= st<>e.starts_local OR z<>e.timezone OR r<>e.repeat OR lead<>e.lead_minutes;
nxt:=e.next_at; idx:=e.occurrence_index;
IF schedule_changed THEN
nxt:=st AT TIME ZONE z; idx:=0;
IF r<>'none' AND nxt<=now() THEN
local_now:=now() AT TIME ZONE z;
idx:=greatest(0,CASE r WHEN 'daily' THEN floor(extract(epoch FROM (local_now-st))/86400)::integer-1 WHEN 'weekly' THEN floor(extract(epoch FROM (local_now-st))/604800)::integer-1 WHEN 'monthly' THEN ((extract(year FROM local_now)-extract(year FROM st))*12+extract(month FROM local_now)-extract(month FROM st))::integer-1 WHEN 'yearly' THEN (extract(year FROM local_now)-extract(year FROM st))::integer-1 END);
LOOP nxt:=(st+CASE r WHEN 'daily' THEN make_interval(days=>idx) WHEN 'weekly' THEN make_interval(days=>idx*7) WHEN 'monthly' THEN make_interval(months=>idx) WHEN 'yearly' THEN make_interval(years=>idx) END) AT TIME ZONE z; EXIT WHEN nxt>now();idx:=idx+1;END LOOP;
END IF;
END IF;
UPDATE public.exai_calendar_events SET title=_draft->>'title',notes=_draft->>'notes',kind=_draft->>'kind',starts_local=st,timezone=z,repeat=r,lead_minutes=lead,sound=(_draft->>'sound')::boolean,vibration=(_draft->>'vibration')::boolean,revision=e.revision+1,next_at=nxt,occurrence_index=idx WHERE id=e.id;
IF schedule_changed THEN DELETE FROM public.exai_calendar_occurrences WHERE event_id=e.id AND revision<=e.revision; ELSE UPDATE public.exai_calendar_occurrences SET revision=e.revision+1 WHERE event_id=e.id AND revision=e.revision; END IF;
RETURN QUERY SELECT * FROM public.exai_calendar_events WHERE id=e.id;
END $$; REVOKE ALL ON FUNCTION public.exai_calendar_edit(uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.exai_calendar_edit(uuid,uuid,integer,jsonb) TO service_role;