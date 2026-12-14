CREATE TABLE public.coin_wallets (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.coin_wallets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coin_wallets FROM anon, authenticated;
GRANT SELECT ON public.coin_wallets TO authenticated;
CREATE POLICY "Players read their own coins" ON public.coin_wallets FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

ALTER TABLE public.draughts_rooms
  ADD COLUMN stake integer NOT NULL DEFAULT 0 CHECK (stake BETWEEN 0 AND 100000),
  ADD COLUMN stake_state text NOT NULL DEFAULT 'none' CHECK (stake_state IN ('none','held','settled'));

CREATE TABLE public.coin_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('training','stake','win','refund')),
  room_id uuid REFERENCES public.draughts_rooms(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX coin_ledger_user_idx ON public.coin_ledger (user_id, created_at DESC);
CREATE INDEX coin_ledger_room_idx ON public.coin_ledger (room_id);
ALTER TABLE public.coin_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coin_ledger FROM anon, authenticated;
GRANT SELECT ON public.coin_ledger TO authenticated;
CREATE POLICY "Players read their own coin history" ON public.coin_ledger FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- The only writer of coin balances; never callable from the browser.
CREATE FUNCTION public.coin_move(_user uuid, _amount integer, _kind text, _room uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE b integer;
BEGIN
 INSERT INTO public.coin_wallets(user_id, balance) VALUES (_user, 0) ON CONFLICT (user_id) DO NOTHING;
 UPDATE public.coin_wallets SET balance = balance + _amount, updated_at = now() WHERE user_id = _user AND balance + _amount >= 0 RETURNING balance INTO b;
 IF b IS NULL THEN RAISE EXCEPTION 'Not enough coins'; END IF;
 INSERT INTO public.coin_ledger(user_id, amount, kind, room_id) VALUES (_user, _amount, _kind, _room);
 RETURN b;
END $$;
REVOKE ALL ON FUNCTION public.coin_move(uuid, integer, text, uuid) FROM PUBLIC, anon, authenticated;

-- Stakes are taken when the game starts and paid out when it ends, whichever way it ends.
CREATE FUNCTION public.draughts_stake_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF NEW.stake IS DISTINCT FROM OLD.stake THEN RAISE EXCEPTION 'Stake is fixed'; END IF;
 NEW.stake_state := OLD.stake_state;
 IF NEW.stake = 0 THEN RETURN NEW; END IF;
 IF OLD.status = 'waiting' AND NEW.status = 'playing' AND OLD.stake_state = 'none' THEN
  IF NEW.black_id IS NULL THEN RAISE EXCEPTION 'Not enough coins'; END IF;
  PERFORM public.coin_move(least(NEW.host_id, NEW.black_id), -NEW.stake, 'stake', NEW.id);
  PERFORM public.coin_move(greatest(NEW.host_id, NEW.black_id), -NEW.stake, 'stake', NEW.id);
  NEW.stake_state := 'held';
 ELSIF NEW.status IN ('finished','closed') AND OLD.stake_state = 'held' THEN
  IF NEW.status = 'finished' AND NEW.winner_id IS NOT NULL AND NEW.winner_id IN (NEW.host_id, NEW.black_id) THEN
   PERFORM public.coin_move(NEW.winner_id, NEW.stake * 2, 'win', NEW.id);
  ELSE
   PERFORM public.coin_move(NEW.host_id, NEW.stake, 'refund', NEW.id);
   PERFORM public.coin_move(NEW.black_id, NEW.stake, 'refund', NEW.id);
  END IF;
  NEW.stake_state := 'settled';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.draughts_stake_guard() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER draughts_stake_guard BEFORE UPDATE ON public.draughts_rooms FOR EACH ROW EXECUTE FUNCTION public.draughts_stake_guard();

-- Open or join a coin game with exactly this stake; the caller must own the stake.
CREATE FUNCTION public.draughts_coin_match(_stake integer) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE me uuid := auth.uid(); p public.profiles; r public.draughts_rooms; rid uuid;
BEGIN
 SELECT * INTO p FROM public.profiles WHERE id = me AND NOT banned; IF p.id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _stake IS NULL OR _stake NOT BETWEEN 1 AND 100000 THEN RAISE EXCEPTION 'Invalid stake'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.game_schedules WHERE game = 'russian-draughts' AND visible) THEN RAISE EXCEPTION 'Game hidden'; END IF;
 IF NOT public.game_is_open('russian-draughts') THEN RAISE EXCEPTION 'Game closed'; END IF;
 PERFORM pg_advisory_xact_lock(761883);
 SELECT d.id INTO rid FROM public.draughts_rooms d JOIN public.draughts_members dm ON dm.room_id = d.id WHERE dm.user_id = me AND dm.role <> 'spectator' AND dm.status = 'accepted' AND d.status IN ('waiting','playing') ORDER BY d.created_at DESC LIMIT 1;
 IF rid IS NOT NULL THEN RETURN rid; END IF;
 IF coalesce((SELECT balance FROM public.coin_wallets WHERE user_id = me), 0) < _stake THEN RAISE EXCEPTION 'Not enough coins'; END IF;
 SELECT d.* INTO r FROM public.draughts_rooms d WHERE d.status = 'waiting' AND d.stake = _stake AND d.black_id IS NULL AND d.host_id <> me AND d.updated_at > now() - interval '90 seconds'
  AND NOT EXISTS (SELECT 1 FROM public.draughts_members dm WHERE dm.room_id = d.id AND dm.user_id = me)
  AND NOT EXISTS (SELECT 1 FROM public.draughts_members dm WHERE dm.room_id = d.id AND dm.role = 'black' AND dm.status = 'invited')
  AND EXISTS (SELECT 1 FROM public.draughts_members dm WHERE dm.room_id = d.id AND dm.user_id = d.host_id AND dm.role = 'white' AND dm.status = 'accepted')
  ORDER BY d.created_at LIMIT 1 FOR UPDATE OF d;
 IF r.id IS NOT NULL THEN
  UPDATE public.draughts_rooms SET black_id = me, updated_at = now() WHERE id = r.id;
  INSERT INTO public.draughts_members(room_id, user_id, role, nickname, avatar) VALUES (r.id, me, 'black', p.ff_nickname, p.avatar_url);
  INSERT INTO public.game_plays(user_id, game_id) VALUES (me, 'russian-draughts') ON CONFLICT DO NOTHING; RETURN r.id;
 END IF;
 INSERT INTO public.draughts_rooms(host_id, stake) VALUES (me, _stake) RETURNING id INTO rid;
 INSERT INTO public.draughts_members(room_id, user_id, role, nickname, avatar) VALUES (rid, me, 'white', p.ff_nickname, p.avatar_url);
 INSERT INTO public.game_plays(user_id, game_id) VALUES (me, 'russian-draughts') ON CONFLICT DO NOTHING; RETURN rid;
END $$;
REVOKE ALL ON FUNCTION public.draughts_coin_match(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.draughts_coin_match(integer) TO authenticated, service_role;

-- Free DEMO matchmaking must never drop a player into a coin room.
DO $do$
DECLARE def text; patched text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO def FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = 'draughts_action';
 patched := replace(def, $s$WHERE d.status='waiting' AND d.black_id IS NULL AND d.host_id<>me$s$, $s$WHERE d.status='waiting' AND d.stake=0 AND d.black_id IS NULL AND d.host_id<>me$s$);
 IF patched = def THEN RAISE EXCEPTION 'draughts_action match clause not found'; END IF;
 EXECUTE patched;
END $do$;

-- Caught coins go into the bank: once for the day's training, and for an owner-prepared preview.
CREATE OR REPLACE FUNCTION public.reaction_training_finish(_hits integer, _avg_ms integer)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE me uuid := auth.uid(); today date := (now() AT TIME ZONE 'Europe/Chisinau')::date; planned boolean; saved integer := 0; earned integer := 0;
BEGIN
 IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT banned) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF _hits IS NULL OR _avg_ms IS NULL OR _hits NOT BETWEEN 0 AND 10 OR _avg_ms NOT BETWEEN 0 AND 5000 THEN RAISE EXCEPTION 'Invalid result'; END IF;
 DELETE FROM public.reaction_training_planned WHERE user_id = me;
 planned := FOUND;
 -- A planned training is a one-off preview and does not use up today's.
 IF NOT planned THEN
  INSERT INTO public.reaction_trainings (user_id, day, hits, avg_ms) VALUES (me, today, _hits, _avg_ms) ON CONFLICT (user_id, day) DO NOTHING;
  GET DIAGNOSTICS saved = ROW_COUNT;
 END IF;
 IF (planned OR saved > 0) AND _hits > 0 THEN
  PERFORM public.coin_move(me, _hits, 'training', NULL);
  earned := _hits;
 END IF;
 RETURN jsonb_build_object('done', true, 'coins', earned, 'balance', coalesce((SELECT balance FROM public.coin_wallets WHERE user_id = me), 0));
END $function$;