import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogCancel, AlertDialogDescription, AlertDialogOverlay, AlertDialogPortal, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useI18n } from '@/lib/i18n';
import { draughtsExitPolicy } from '@/lib/draughts-exit';

export function DraughtsExitDialog({ open, onOpenChange, onConfirm, opponent, active, spectator = false, busy = false, prizeMatch = false }: {
  open: boolean; onOpenChange: (open: boolean) => void; onConfirm: () => void;
  opponent: 'robot' | 'player'; active: boolean; spectator?: boolean; busy?: boolean; prizeMatch?: boolean;
}) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const policy = draughtsExitPolicy(opponent, active, spectator);
  return <AlertDialog open={open} onOpenChange={value => { if (!busy) onOpenChange(value); }}>
    <AlertDialogPortal><AlertDialogOverlay className="z-[110] bg-background/80"/>
      <AlertDialogPrimitive.Content className="fixed left-1/2 top-1/2 z-[120] grid max-h-[calc(100dvh-24px)] w-[min(340px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-md border border-border bg-background p-5 shadow-lg">
        <LogOut className="h-7 w-7 text-secondary" aria-hidden/>
        <AlertDialogTitle className="text-base leading-snug">{L('Sigur dorești să părăsești acest meci?', 'Ты точно хочешь покинуть этот матч?')}</AlertDialogTitle>
        <AlertDialogDescription>{policy.forfeitsMatch
          ? L('Dacă ieși, adversarul câștigă meciul. Este DEMO, fără pierdere de diamante.', 'Если выйдешь, соперник победит. Это ДЕМО — алмазы не теряются.')
          : opponent === 'robot' ? prizeMatch ? L('Partida cu robotul se va încheia, fără premiu și fără pierdere de diamante.', 'Матч с роботом завершится без приза и без потери алмазов.') : L('Partida DEMO cu robotul se va încheia.', 'ДЕМО-матч с роботом завершится.')
          : L('Vei ieși din acest meci.', 'Ты выйдешь из этого матча.')}</AlertDialogDescription>
        <div className="grid grid-cols-2 gap-2">
          <AlertDialogCancel asChild><Button variant="outline" className="mt-0" disabled={busy}>{L('Rămân', 'Остаться')}</Button></AlertDialogCancel>
          <Button variant="destructive" disabled={busy} onClick={onConfirm}>{busy ? L('Se închide…', 'Выходим…') : L('Părăsește', 'Выйти')}</Button>
        </div>
      </AlertDialogPrimitive.Content>
    </AlertDialogPortal>
  </AlertDialog>;
}