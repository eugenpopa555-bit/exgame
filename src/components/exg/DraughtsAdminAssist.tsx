import { useEffect, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { LoaderCircle, LockKeyhole, UnlockKeyhole, X } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogClose, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from '@/components/ui/dialog';
import { useI18n } from '@/lib/i18n';
import { requestAdminPracticeHint } from '@/lib/draughts-assistance.functions';
import type { CheckerMove, DraughtsState } from '@/lib/draughts-rules';

export function DraughtsAdminAssist({ state, started, onHint }: { state: DraughtsState; started: boolean; onHint: (state: DraughtsState, move: CheckerMove | null) => void }) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const request = useServerFn(requestAdminPracticeHint);
  const [open, setOpen] = useState(false), [code, setCode] = useState(''), [activated, setActivated] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  useEffect(() => {
    onHint(state, null);
    if (!activated || !started || state.turn !== 'white' || state.winner) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setBusy(true);
      void request({ data: { code, state } }).then(result => {
        if (cancelled) return;
        if (!result.ok) { setActivated(false); setCode(''); return; }
        onHint(state, result.move);
      }).catch(() => { if (!cancelled) { setActivated(false); setCode(''); } })
        .finally(() => { if (!cancelled) setBusy(false); });
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); setBusy(false); };
  }, [state, started, activated, code, request, onHint]);
  const toggle = () => {
    if (activated) { setActivated(false); setCode(''); onHint(state, null); }
    else { setError(null); setCode(''); setOpen(true); }
  };
  const activate = async () => {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const result = await request({ data: { code, state } });
      if (!result.ok) { setError(result.error === 'wrong_code' ? L('Cod incorect.', 'Неверный код.') : L('Ajutorul nu este disponibil pentru acest cont.', 'Помощь недоступна для этого аккаунта.')); return; }
      setActivated(true); setOpen(false);
      if (started) onHint(state, result.move);
    } catch { setError(L('Nu s-a putut verifica accesul. Reîncearcă.', 'Не удалось проверить доступ. Повтори.')); }
    finally { setBusy(false); }
  };
  return <>
    <Button type="button" variant="ghost" size="icon" className={`draughts-admin-lock ${activated ? 'text-gold' : 'text-muted-foreground'}`} aria-label={activated ? L('Dezactivează ajutorul', 'Отключить помощь') : L('Ajutor administrator', 'Помощь администратора')} title={activated ? L('Dezactivează ajutorul', 'Отключить помощь') : L('Ajutor administrator', 'Помощь администратора')} aria-pressed={activated} onClick={toggle}>{busy ? <LoaderCircle className="animate-spin"/> : activated ? <UnlockKeyhole/> : <LockKeyhole/>}</Button>
    <Dialog open={open} onOpenChange={value => { setOpen(value); if (!value && !activated) setCode(''); }}>
      <DialogPortal><DialogOverlay className="z-[110] bg-background/80"/>
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-[120] grid w-[min(280px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 gap-3 rounded-md border border-border bg-background p-4 shadow-lg">
          <DialogTitle className="pr-6">{L('Ajutor · ROBOT DEMO', 'Помощь · РОБОТ ДЕМО')}</DialogTitle>
          <DialogDescription>{L('Mutări recomandate. Fără premii; victoria nu este garantată.', 'Рекомендуемые ходы. Без призов; победа не гарантирована.')}</DialogDescription>
          <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void activate(); }}>
            <label htmlFor="draughts-assist-code" className="text-sm">{L('Cod de activare', 'Код активации')}</label>
            <Input id="draughts-assist-code" type="password" inputMode="numeric" autoComplete="off" maxLength={12} required value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))}/>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={busy || !code}>{busy && <LoaderCircle className="animate-spin"/>}{L('Activează', 'Активировать')}</Button>
          </form>
          <DialogClose asChild><Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1 h-7 w-7" aria-label={L('Închide', 'Закрыть')}><X/></Button></DialogClose>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  </>;
}