import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

export function ReadFailure({ onRetry, busy = false, className = '' }: { onRetry: () => unknown; busy?: boolean; className?: string }) {
  const { lang } = useI18n();
  return <div role="alert" className={`flex flex-wrap items-center justify-center gap-3 bg-background p-3 text-sm text-muted-foreground ${className}`}><p>{lang === 'ru' ? 'Данные временно недоступны.' : 'Datele sunt temporar indisponibile.'}</p><Button variant="outline" size="sm" disabled={busy} onClick={() => void onRetry()}><RotateCcw/>{lang === 'ru' ? 'Повторить' : 'Reîncearcă'}</Button></div>;
}