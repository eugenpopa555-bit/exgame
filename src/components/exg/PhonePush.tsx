import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useRouter } from '@tanstack/react-router';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { registerPhone } from '@/lib/push.functions';
import { hasAndroidPush, PushNotifications, rememberPhoneToken, preparePhoneAlerts } from '@/lib/native-push';
import { safePushDestination } from '@/lib/push-policy';

export function PhonePush() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const register = useServerFn(registerPhone);
  const router = useRouter();
  useEffect(() => {
    if (!userId || !hasAndroidPush()) return;
    let live = true;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    async function setup() {
      await preparePhoneAlerts();
      const tokenListener = await PushNotifications.addListener('registration', ({ value }) => {
        if (!live) return;
        rememberPhoneToken(value);
        void register({ data: { token: value } }).catch(() => toast.error(lang === 'ru' ? 'Не удалось подключить уведомления.' : 'Nu am putut activa notificările.'));
      });
      handles.push(tokenListener);
      handles.push(await PushNotifications.addListener('registrationError', () => {
        if (live) toast.error(lang === 'ru' ? 'Не удалось подключить уведомления.' : 'Nu am putut activa notificările.');
      }));
      handles.push(await PushNotifications.addListener('pushNotificationReceived', notification => {
        if (live) toast(notification.title ?? 'EX GAMING', { description: notification.body });
      }));
      handles.push(await PushNotifications.addListener('pushNotificationActionPerformed', action => {
        if (!live) return;
        const destination = safePushDestination(action.notification.data?.path);
        if (destination) void router.history.push(destination);
      }));
      if (!live) { await Promise.all(handles.map(h => h.remove())); return; }
      const permission = await PushNotifications.checkPermissions();
      if (permission.receive === 'granted') await PushNotifications.register();
    }
    void setup().catch(() => {});
    return () => { live = false; void Promise.all(handles.map(h => h.remove())); };
  }, [userId, register, lang, router]);
  return null;
}

export function PhonePushControl() {
  const { lang } = useI18n();
  const { userId } = useAuth();
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setAvailable(hasAndroidPush()); }, []);
  if (!available || !userId) return null;
  return <Button variant="ghost" disabled={busy} className="w-full justify-start gap-2 px-5" onClick={async () => {
    setBusy(true);
    try {
      await preparePhoneAlerts();
      const permission = await PushNotifications.requestPermissions();
      if (permission.receive !== 'granted') {
        toast.error(lang === 'ru' ? 'Разрешите уведомления в настройках телефона.' : 'Permite notificările din setările telefonului.');
        return;
      }
      await PushNotifications.register();
    } catch { toast.error(lang === 'ru' ? 'Не удалось подключить уведомления.' : 'Nu am putut activa notificările.'); }
    finally { setBusy(false); }
  }}><Bell className="h-4 w-4" />{lang === 'ru' ? 'Уведомления на телефоне' : 'Notificări pe telefon'}</Button>;
}