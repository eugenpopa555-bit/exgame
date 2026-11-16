CREATE OR REPLACE FUNCTION public.social_repost_delivery_media(_notification uuid, _user uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('path', i.media_path, 'mime', i.mime, 'preview', (SELECT o.name FROM storage.objects o WHERE o.bucket_id='social-media' AND o.name=i.user_id::text||'/'||i.id::text||'/'||n.actor_id::text||'.repost.jpg' AND o.metadata->>'mimetype'='image/jpeg' LIMIT 1))
 FROM public.notifications n JOIN public.social_items i ON i.id=n.social_item_id
 WHERE n.id=_notification AND n.user_id=_user AND n.type='social_repost' AND public.social_delivery_allowed(n.id,_user)
 AND EXISTS(SELECT 1 FROM public.social_interactions a WHERE a.item_id=i.id AND a.user_id=n.actor_id AND a.kind='repost');
$$;
REVOKE ALL ON FUNCTION public.social_repost_delivery_media(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.social_repost_delivery_media(uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.telegram_repost_copy() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n public.notifications;
BEGIN
 SELECT * INTO n FROM public.notifications WHERE id=NEW.notification_id AND user_id=NEW.user_id AND type='social_repost';
 IF FOUND THEN
  NEW.body_ro:='Prietenul tău '||coalesce(n.actor_name,'EX GAMING')||' a repostat o postare.';
  NEW.body_ru:='Твой друг '||coalesce(n.actor_name,'EX GAMING')||' сделал репост публикации.';
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.telegram_repost_copy() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER telegram_repost_copy BEFORE INSERT ON public.telegram_deliveries FOR EACH ROW EXECUTE FUNCTION public.telegram_repost_copy();