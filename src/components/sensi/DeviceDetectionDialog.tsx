import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, ScanLine, Smartphone, X } from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '@/lib/i18n';
import { DETECTABLE_KEYS, detectPhone, type DeviceDetection } from '@/lib/sensi-device';
import type { Device } from '@/lib/sensi';

type Props = {
  labels: Record<keyof Device, string>;
  onDetected: (result: DeviceDetection) => void;
};

/** Explicit GO reads local hardware signals and applies only facts returned by Android or the browser. */
export function DeviceDetectionDialog({ labels, onDetected }: Props) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'scanning' | 'done'>('idle');
  const [result, setResult] = useState<DeviceDetection | null>(null);

  const changeOpen = (next: boolean) => {
    if (!next && phase === 'scanning') return;
    setOpen(next);
    if (next) { setPhase('idle'); setResult(null); }
  };
  const run = async () => {
    if (phase === 'scanning') return;
    setPhase('scanning');
    try {
      const [detected] = await Promise.all([
        detectPhone(),
        new Promise((resolve) => setTimeout(resolve, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650)),
      ]);
      setResult(detected);
      setPhase('done');
      onDetected(detected);
      const count = Object.keys(detected.device).length;
      if (count) toast.success(L('Datele telefonului au fost completate automat', 'Данные телефона заполнены автоматически'));
      else toast.error(L('Telefonul nu a putut fi recunoscut. Completează datele manual.', 'Телефон не распознан. Заполни данные вручную.'));
    } catch {
      setPhase('idle');
      toast.error(L('Detectarea nu a reușit. Încearcă din nou sau completează manual.', 'Не удалось определить телефон. Попробуй снова или заполни вручную.'));
    }
  };

  const found = result?.device ?? {};
  const missingAfter = result ? (Object.keys(labels) as (keyof Device)[]).filter((key) => !result.device[key]) : [];
  const displayValue = (key: DetectableKey) => {
    const value = found[key];
    if (!value) return '';
    if (key === 'os') return value === 'android' ? `Android ${result?.osVersion ?? ''}`.trim() : 'iOS';
    if (key === 'hz') return `${value} Hz`;
    if (key === 'ram') return `${value} GB`;
    if (key === 'screen') return `${value}″`;
    return value;
  };

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <button type="button" className="sensi-detect-open"><ScanLine />{L('Detectează telefonul', 'Определить телефон')}<span>AUTO</span></button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="sensi-detect-overlay" />
        <Dialog.Content className="sensi-detect-dialog" onEscapeKeyDown={(event) => { if (phase === 'scanning') event.preventDefault(); }} onPointerDownOutside={(event) => { if (phase === 'scanning') event.preventDefault(); }}>
          <Dialog.Close className="sensi-detect-close" disabled={phase === 'scanning'} aria-label={L('Închide', 'Закрыть')}><X /></Dialog.Close>
          <div className="sensi-detect-symbol" data-scanning={phase === 'scanning'}><Smartphone /><i aria-hidden="true" /></div>
          <Dialog.Title className="sensi-detect-title">{phase === 'done' ? L('Telefon verificat', 'Телефон проверен') : L('Detectare automată', 'Автоопределение')}</Dialog.Title>
          <Dialog.Description className="sensi-detect-description">
            {phase === 'done'
              ? L('Datele găsite au fost puse în profilul curent. Verifică-le înainte de generare.', 'Найденные данные добавлены в текущий профиль. Проверь их перед генерацией.')
              : L('Apasă GO și datele confirmate de telefon se completează singure. Nimic nu este inventat.', 'Нажми GO — подтверждённые телефоном данные заполнятся автоматически. Ничего не выдумывается.')}
          </Dialog.Description>

          {phase !== 'done' && <>
            <div className="sensi-detect-privacy">{L('Se citesc doar datele tehnice ale telefonului. FPS-ul din joc și rata tactilă se completează manual.', 'Считываются только технические данные телефона. FPS в игре и частота сенсора заполняются вручную.')}</div>
            <button type="button" className="sensi-cta sensi-detect-go" disabled={phase === 'scanning'} onClick={() => void run()}>
              <ScanLine className="h-5 w-5" />{phase === 'scanning' ? L('SE CITEȘTE…', 'СЧИТЫВАНИЕ…') : 'GO'}
            </button>
          </>}

          {phase === 'done' && result && <>
            <p className="sensi-detect-source">{result.source === 'android'
              ? result.nativeRevision === 2
                ? L('DPI fizic aproximativ și Hz maxim, citite din Android. RAM poate fi mai mic decât varianta comercială.', 'Приблизительный физический DPI и максимум Гц из Android. RAM может быть меньше коммерческого варианта.')
                : L('Versiunea veche a aplicației nu confirmă DPI fizic sau Hz maxim; completează-le manual.', 'Старая версия приложения не подтверждает физический DPI и максимум Гц; заполни их вручную.')
              : L('Browserul nu confirmă DPI fizic; Hz este valoarea măsurată acum. Unele telefoane ascund modelul sau memoria.', 'Браузер не подтверждает физический DPI; Гц измерены сейчас. Некоторые телефоны скрывают модель или память.')}</p>
            <div className="sensi-detect-results">
              {DETECTABLE_KEYS.map((key) => <div key={key} className="sensi-detect-result" data-found={!!found[key]}>
                <span>{labels[key]}</span><strong>{displayValue(key) || L('Negăsit', 'Не найдено')}</strong>{found[key] ? <Check aria-hidden="true" /> : <span className="sensi-detect-empty">—</span>}
              </div>)}
            </div>
            {missingAfter.length > 0 && <p className="sensi-note">{L('Mai completezi manual: ', 'Заполни вручную: ')}{missingAfter.map((key) => labels[key]).join(' · ')}</p>}
            <Dialog.Close asChild><button type="button" className="sensi-cta mt-4">{L('Vezi setările completate', 'Посмотреть настройки')}</button></Dialog.Close>
          </>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type DetectableKey = (typeof DETECTABLE_KEYS)[number];
