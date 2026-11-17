import { useEffect, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { Camera, Mic } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { readCallPermissions, requestCallPermission, type CaptureKind, type CapturePermissions } from '@/lib/call-permissions';
import { hasNativeCalls, NativeCalls } from '@/lib/native-calls';

function PermissionControls() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const [states, setStates] = useState<CapturePermissions>({ microphone: 'unknown', camera: 'unknown' });
  const [busy, setBusy] = useState<CaptureKind | null>(null);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    const update = () => { void readCallPermissions().then(value => { if (active) setStates(value); }); };
    update();
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    const watches: PermissionStatus[] = [];
    for (const name of ['microphone', 'camera']) {
      void navigator.permissions?.query({ name: name as PermissionName }).then(status => {
        if (!active) return;
        status.addEventListener('change', update); watches.push(status);
      }).catch(() => {});
    }
    return () => { active = false; window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', update); watches.forEach(status => status.removeEventListener('change', update)); };
  }, []);
  const change = async (kind: CaptureKind) => {
    if (states[kind] === 'granted' || states[kind] === 'denied') {
      setNotice(ru ? 'Измени разрешение в настройках приложения или сайта на телефоне.' : 'Schimbă permisiunea în setările aplicației sau ale site-ului de pe telefon.');
      if (hasNativeCalls()) { try { await NativeCalls.openPermissionSettings(); } catch { /* Older APK uses phone settings manually. */ } }
      return;
    }
    setBusy(kind); setNotice('');
    try { const state = await requestCallPermission(kind); setStates(current => ({ ...current, [kind]: state })); }
    catch { setNotice(ru ? 'Доступ не получен. Проверь разрешения телефона.' : 'Accesul nu a fost acordat. Verifică permisiunile telefonului.'); setStates(await readCallPermissions()); }
    finally { setBusy(null); }
  };
  return <div className="space-y-3">
    {(['microphone', 'camera'] as const).map(kind => {
      const Icon = kind === 'microphone' ? Mic : Camera;
      const label = kind === 'microphone' ? (ru ? 'Микрофон' : 'Microfon') : (ru ? 'Камера' : 'Cameră');
      const state = states[kind];
      return <div key={kind} className="flex items-center gap-3 py-2">
        <Icon className="h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{label}</p><p className="text-xs text-muted-foreground">{busy === kind ? (ru ? 'Проверка…' : 'Se verifică…') : state === 'granted' ? (ru ? 'Разрешено' : 'Permis') : state === 'denied' ? (ru ? 'Заблокировано' : 'Blocat') : state === 'unknown' ? (ru ? 'Не подтверждено' : 'Neconfirmat') : state === 'unavailable' ? (ru ? 'Недоступно' : 'Indisponibil') : (ru ? 'Не разрешено' : 'Nepermis')}</p></div>
        <Switch aria-label={label} checked={state === 'granted'} disabled={busy !== null || state === 'unavailable'} onCheckedChange={() => void change(kind)} />
      </div>;
    })}
    {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
  </div>;
}

export function CallPermissionSettings() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  if (!userId) return null;
  return <section className="px-5 py-3.5"><h3 className="mb-2 text-sm font-semibold">{lang === 'ru' ? 'Разрешения звонков' : 'Permisiuni pentru apeluri'}</h3><PermissionControls /></section>;
}

export function CallPermissionWelcome() {
  const { ready, userId, profile } = useAuth();
  const { lang } = useI18n();
  const path = useRouterState({ select: s => s.location.pathname });
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!ready || !userId || !profile?.ff_uid || path !== '/') { setOpen(false); return; }
    let active = true;
    const update = () => {
      if (sessionStorage.getItem('exg-confirm-clan') === 'yes') return;
      if (localStorage.getItem(`exg-call-permissions:${userId}`) === 'seen') return;
      void readCallPermissions().then(states => {
        if (!active) return;
        if (states.camera === 'granted' && states.microphone === 'granted') localStorage.setItem(`exg-call-permissions:${userId}`, 'seen');
        else setOpen(true);
      });
    };
    update(); window.addEventListener('exg-clan-confirmed', update);
    return () => { active = false; window.removeEventListener('exg-clan-confirmed', update); };
  }, [ready, userId, profile?.ff_uid, path]);
  const close = () => { if (userId) localStorage.setItem(`exg-call-permissions:${userId}`, 'seen'); setOpen(false); };
  return <Dialog open={open} onOpenChange={value => { if (!value) close(); }}>
    <DialogContent className="max-w-sm rounded-lg p-6">
      <DialogTitle>{lang === 'ru' ? 'Микрофон и камера' : 'Microfon și cameră'}</DialogTitle>
      <DialogDescription>{lang === 'ru' ? 'Разреши доступ для голосовых и видеозвонков. Телефон может запросить подтверждение. Изменить разрешения можно в настройках.' : 'Permite accesul pentru apeluri audio și video. Telefonul poate cere confirmare. Poți schimba permisiunile din Setări.'}</DialogDescription>
      <PermissionControls />
      <Button onClick={close}>{lang === 'ru' ? 'Продолжить' : 'Continuă'}</Button>
    </DialogContent>
  </Dialog>;
}