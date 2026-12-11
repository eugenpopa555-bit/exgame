import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Bot, Sparkles } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useSettings } from '@/lib/data';
import { adminSetAiCreditPause } from '@/lib/ex-ai.functions';
import { Switch } from '@/components/ui/switch';

export function AiCreditAdmin() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const { data, isLoading } = useSettings();
  const save = useServerFn(adminSetAiCreditPause);
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const paused = data?.ai_credit_pause ?? true;
  const L = (ro: string, russian: string) => ru ? russian : ro;

  return <section className="glass-card mb-6 space-y-4 p-4">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Bot className="size-6" /></span>
      <div><h2 className="text-xl">EX AI · {L('credite', 'кредиты')}</h2><p className="text-sm text-muted-foreground">{L('Controlează mesajele, imaginile și vocea.', 'Управление сообщениями, изображениями и голосом.')}</p></div>
    </div>
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/45 p-3">
      <label htmlFor="admin-ai-credit-pause" className="font-semibold">{L('Oprește consumul de credite suplimentare', 'Остановить расход дополнительных кредитов')}<span className="mt-1 block text-sm font-normal text-muted-foreground">{paused ? L('Activat · EX AI este oprit la limita gratuită', 'Включено · EX AI остановлен на бесплатном лимите') : L('Oprit · EX AI poate folosi credite suplimentare', 'Выключено · EX AI может использовать дополнительные кредиты')}</span></label>
      <Switch id="admin-ai-credit-pause" checked={paused} disabled={busy || isLoading || !data} onCheckedChange={async checked => {
        setBusy(true);
        try {
          const saved = await save({ data: { paused: checked } });
          client.setQueryData(['settings'], { ...data, ...saved });
          await client.invalidateQueries({ queryKey: ['settings'] });
          toast.success(saved.ai_credit_pause ? L('Pauza de credite a fost activată', 'Пауза кредитов включена') : L('EX AI a fost activat cu credite suplimentare', 'EX AI включён с дополнительными кредитами'));
        } catch { toast.error(L('Setarea nu a putut fi salvată', 'Не удалось сохранить настройку')); }
        finally { setBusy(false); }
      }} />
    </div>
    <p className="flex gap-2 text-sm text-muted-foreground"><Sparkles className="mt-0.5 size-4 shrink-0 text-gold" />{L('Când dezactivezi pauza, fiecare răspuns, imagine sau convorbire vocală poate consuma credit suplimentar. Poți reactiva pauza oricând.', 'Когда пауза выключена, каждый ответ, изображение или голосовой разговор может расходовать дополнительные кредиты. Паузу можно включить снова в любой момент.')}</p>
  </section>;
}
