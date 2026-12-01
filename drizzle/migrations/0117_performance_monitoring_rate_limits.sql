-- Indexes for measured filters and uncovered foreign keys
CREATE INDEX IF NOT EXISTS direct_messages_unread_idx ON public.direct_messages(recipient_id, sender_id) WHERE read_at IS NULL AND NOT deleted;
CREATE INDEX IF NOT EXISTS direct_messages_sender_idx ON public.direct_messages(sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS direct_messages_recipient_idx ON public.direct_messages(recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS friendships_requester_idx ON public.friendships(requester_id);
CREATE INDEX IF NOT EXISTS friendships_addressee_idx ON public.friendships(addressee_id);
CREATE INDEX IF NOT EXISTS notifications_war_idx ON public.notifications(war_id) WHERE war_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS notifications_request_idx ON public.notifications(request_id) WHERE request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS api_sync_logs_created_idx ON public.api_sync_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS messages_user_idx ON public.messages(user_id);
CREATE INDEX IF NOT EXISTS kw_lobby_messages_user_idx ON public.kw_lobby_messages(user_id);
CREATE INDEX IF NOT EXISTS kw_participants_user_idx ON public.kw_participants(user_id);
CREATE INDEX IF NOT EXISTS race_room_members_user_idx ON public.race_room_members(user_id);
CREATE INDEX IF NOT EXISTS social_items_user_idx ON public.social_items(user_id);
CREATE INDEX IF NOT EXISTS social_comments_user_idx ON public.social_comments(user_id);
CREATE INDEX IF NOT EXISTS social_interactions_user_idx ON public.social_interactions(user_id);
CREATE INDEX IF NOT EXISTS clan_wars_from_clan_idx ON public.clan_wars(from_clan_id);
CREATE INDEX IF NOT EXISTS clan_wars_to_clan_idx ON public.clan_wars(to_clan_id);
CREATE INDEX IF NOT EXISTS push_deliveries_user_idx ON public.push_deliveries(user_id);
CREATE INDEX IF NOT EXISTS telegram_deliveries_notification_idx ON public.telegram_deliveries(notification_id) WHERE notification_id IS NOT NULL;

-- Monitoring (service-only; the owner reads through admin_perf_overview)
CREATE TABLE public.perf_minutes(
  minute timestamptz NOT NULL, name text NOT NULL,
  calls integer NOT NULL DEFAULT 0, errors integer NOT NULL DEFAULT 0,
  total_ms bigint NOT NULL DEFAULT 0, max_ms integer NOT NULL DEFAULT 0,
  b0 integer NOT NULL DEFAULT 0, b1 integer NOT NULL DEFAULT 0, b2 integer NOT NULL DEFAULT 0, b3 integer NOT NULL DEFAULT 0, b4 integer NOT NULL DEFAULT 0,
  PRIMARY KEY(minute, name));
GRANT ALL ON public.perf_minutes TO service_role;
ALTER TABLE public.perf_minutes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.perf_errors(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), name text NOT NULL, message text NOT NULL);
CREATE INDEX perf_errors_at_idx ON public.perf_errors(at DESC);
GRANT ALL ON public.perf_errors TO service_role;
ALTER TABLE public.perf_errors ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.online_minutes(minute timestamptz PRIMARY KEY, users integer NOT NULL, sessions integer NOT NULL);
GRANT ALL ON public.online_minutes TO service_role;
ALTER TABLE public.online_minutes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.perf_sample_online() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
  INSERT INTO public.online_minutes(minute, users, sessions)
  SELECT date_trunc('minute', now()), count(DISTINCT user_id)::int, count(*)::int FROM public.app_online_sessions WHERE seen_at > now() - interval '90 seconds'
  ON CONFLICT(minute) DO UPDATE SET users=GREATEST(online_minutes.users, EXCLUDED.users), sessions=GREATEST(online_minutes.sessions, EXCLUDED.sessions)
$$;
REVOKE EXECUTE ON FUNCTION public.perf_sample_online() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.perf_sample_online() TO service_role;

CREATE OR REPLACE FUNCTION public.perf_record(_rows jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  INSERT INTO public.perf_minutes(minute,name,calls,errors,total_ms,max_ms,b0,b1,b2,b3,b4)
  SELECT date_trunc('minute', now()), r.name, sum(r.calls)::int, sum(r.errors)::int, sum(r.total_ms)::bigint, max(r.max_ms)::int, sum(r.b0)::int, sum(r.b1)::int, sum(r.b2)::int, sum(r.b3)::int, sum(r.b4)::int
  FROM jsonb_to_recordset(_rows) AS r(name text, calls int, errors int, total_ms bigint, max_ms int, b0 int, b1 int, b2 int, b3 int, b4 int)
  WHERE r.name IS NOT NULL AND r.calls > 0 GROUP BY r.name
  ON CONFLICT(minute,name) DO UPDATE SET calls=perf_minutes.calls+EXCLUDED.calls, errors=perf_minutes.errors+EXCLUDED.errors, total_ms=perf_minutes.total_ms+EXCLUDED.total_ms,
    max_ms=GREATEST(perf_minutes.max_ms,EXCLUDED.max_ms), b0=perf_minutes.b0+EXCLUDED.b0, b1=perf_minutes.b1+EXCLUDED.b1, b2=perf_minutes.b2+EXCLUDED.b2, b3=perf_minutes.b3+EXCLUDED.b3, b4=perf_minutes.b4+EXCLUDED.b4;
  PERFORM public.perf_sample_online();
  IF random() < 0.02 THEN
    DELETE FROM public.perf_minutes WHERE minute < now() - interval '14 days';
    DELETE FROM public.perf_errors WHERE at < now() - interval '14 days';
    DELETE FROM public.online_minutes WHERE minute < now() - interval '14 days';
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.perf_record(jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.perf_record(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_perf_overview() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; queries jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'superadmin') THEN RAISE EXCEPTION 'Forbidden'; END IF;
  PERFORM public.perf_sample_online();
  BEGIN
    EXECUTE $q$ SELECT coalesce(jsonb_agg(x), '[]'::jsonb) FROM (
      SELECT left(regexp_replace(s.query, '\s+', ' ', 'g'), 160) AS query, s.calls, round(s.mean_exec_time::numeric, 2) AS mean_ms, round(s.max_exec_time::numeric, 1) AS max_ms, round(s.total_exec_time::numeric) AS total_ms
      FROM extensions.pg_stat_statements s JOIN pg_database d ON d.oid=s.dbid AND d.datname=current_database()
      WHERE s.query ILIKE '%public%' AND s.query NOT ILIKE '%pg_stat_statements%'
      ORDER BY s.total_exec_time DESC LIMIT 8) x $q$ INTO queries;
  EXCEPTION WHEN OTHERS THEN queries := '[]'::jsonb; END;
  SELECT jsonb_build_object(
    'at', now(),
    'db', (SELECT jsonb_build_object('size_bytes', pg_database_size(current_database()), 'connections', d.numbackends, 'max_connections', current_setting('max_connections')::int,
        'commits', d.xact_commit, 'rollbacks', d.xact_rollback, 'cache_hit', CASE WHEN d.blks_hit+d.blks_read>0 THEN round(100.0*d.blks_hit/(d.blks_hit+d.blks_read), 2) END,
        'deadlocks', d.deadlocks, 'since', d.stats_reset) FROM pg_stat_database d WHERE d.datname=current_database()),
    'online', jsonb_build_object(
      'users', (SELECT count(DISTINCT user_id) FROM public.app_online_sessions WHERE seen_at > now()-interval '90 seconds'),
      'sessions', (SELECT count(*) FROM public.app_online_sessions WHERE seen_at > now()-interval '90 seconds'),
      'peak_24h', (SELECT coalesce(max(users),0) FROM public.online_minutes WHERE minute > now()-interval '24 hours'),
      'registered', (SELECT count(*) FROM public.profiles),
      'series', (SELECT coalesce(jsonb_agg(jsonb_build_object('t', h, 'users', u) ORDER BY h), '[]'::jsonb) FROM (SELECT date_trunc('hour', minute) h, max(users) u FROM public.online_minutes WHERE minute > now()-interval '24 hours' GROUP BY 1) s)),
    'windows', (SELECT jsonb_object_agg(w.label, (SELECT jsonb_build_object('calls', coalesce(sum(calls),0), 'errors', coalesce(sum(errors),0), 'total_ms', coalesce(sum(total_ms),0), 'max_ms', coalesce(max(max_ms),0),
        'b', jsonb_build_array(coalesce(sum(b0),0), coalesce(sum(b1),0), coalesce(sum(b2),0), coalesce(sum(b3),0), coalesce(sum(b4),0))) FROM public.perf_minutes p WHERE p.minute > now()-w.span))
      FROM (VALUES ('m15', interval '15 minutes'), ('h1', interval '1 hour'), ('h24', interval '24 hours')) AS w(label, span)),
    'functions', (SELECT coalesce(jsonb_agg(f ORDER BY (f->>'total_ms')::bigint DESC), '[]'::jsonb) FROM (
      SELECT jsonb_build_object('name', name, 'calls', sum(calls), 'errors', sum(errors), 'total_ms', sum(total_ms), 'max_ms', max(max_ms),
        'b', jsonb_build_array(sum(b0), sum(b1), sum(b2), sum(b3), sum(b4))) f
      FROM public.perf_minutes WHERE minute > now()-interval '24 hours' GROUP BY name ORDER BY sum(total_ms) DESC LIMIT 15) t),
    'hours', (SELECT coalesce(jsonb_agg(jsonb_build_object('t', h, 'calls', c, 'errors', e, 'avg_ms', a) ORDER BY h), '[]'::jsonb) FROM (
      SELECT date_trunc('hour', minute) h, sum(calls) c, sum(errors) e, round(sum(total_ms)::numeric/NULLIF(sum(calls),0)) a FROM public.perf_minutes WHERE minute > now()-interval '24 hours' GROUP BY 1) s),
    'errors', (SELECT coalesce(jsonb_agg(jsonb_build_object('at', at, 'name', name, 'message', message) ORDER BY at DESC), '[]'::jsonb) FROM (SELECT at, name, message FROM public.perf_errors ORDER BY at DESC LIMIT 20) e),
    'provider', (SELECT coalesce(jsonb_object_agg(status, n), '{}'::jsonb) FROM (SELECT status, count(*) n FROM public.api_sync_logs WHERE created_at > now()-interval '24 hours' GROUP BY status) s),
    'queues', jsonb_build_object(
      'telegram', (SELECT count(*) FROM public.telegram_deliveries WHERE status IN ('pending','sending')),
      'push', (SELECT count(*) FROM public.push_deliveries WHERE status IN ('pending','sending'))),
    'queries', queries
  ) INTO result;
  RETURN result;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_perf_overview() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_perf_overview() TO authenticated, service_role;

-- Ad-hoc rate limiting (fixed windows, service-only)
CREATE TABLE public.rate_limit_hits(key text NOT NULL, bucket timestamptz NOT NULL, hits integer NOT NULL DEFAULT 1, PRIMARY KEY(key, bucket));
GRANT ALL ON public.rate_limit_hits TO service_role;
ALTER TABLE public.rate_limit_hits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.rate_limit_take(_key text, _limit integer, _seconds integer) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE slot timestamptz := to_timestamp(floor(extract(epoch FROM now()) / _seconds) * _seconds); n integer;
BEGIN
  IF _key IS NULL OR _limit < 1 OR _seconds < 1 THEN RAISE EXCEPTION 'Invalid limit'; END IF;
  INSERT INTO public.rate_limit_hits(key, bucket) VALUES(_key, slot)
  ON CONFLICT(key, bucket) DO UPDATE SET hits = rate_limit_hits.hits + 1 RETURNING hits INTO n;
  IF n = 1 THEN DELETE FROM public.rate_limit_hits WHERE key = _key AND bucket < slot; END IF;
  IF random() < 0.01 THEN DELETE FROM public.rate_limit_hits WHERE bucket < now() - interval '1 day'; END IF;
  RETURN n <= _limit;
END $$;
REVOKE EXECUTE ON FUNCTION public.rate_limit_take(text, integer, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_take(text, integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.limit_chat_messages() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE author text := coalesce(to_jsonb(NEW)->>'sender_id', to_jsonb(NEW)->>'user_id');
BEGIN
  IF author IS NOT NULL AND NOT public.rate_limit_take('chat:' || author, 40, 60) THEN
    RAISE EXCEPTION 'Rate limited' USING ERRCODE = 'P0001', HINT = 'Too many messages in one minute';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.limit_chat_messages() FROM public, anon, authenticated;

CREATE TRIGGER limit_direct_messages BEFORE INSERT ON public.direct_messages FOR EACH ROW EXECUTE FUNCTION public.limit_chat_messages();
CREATE TRIGGER limit_clan_messages BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.limit_chat_messages();
CREATE TRIGGER limit_kw_lobby_messages BEFORE INSERT ON public.kw_lobby_messages FOR EACH ROW EXECUTE FUNCTION public.limit_chat_messages();