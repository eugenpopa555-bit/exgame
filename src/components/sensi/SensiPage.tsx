import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import fireButtonAsset from '@/assets/sensi-fire-button.webp.asset.json';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Copy, Crosshair, History, Plus, RotateCcw, Save, SlidersHorizontal, Sparkles, Target, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { useI18n } from '@/lib/i18n';
import { DeviceDetectionDialog } from '@/components/sensi/DeviceDetectionDialog';
import { SensyBoosterButton } from '@/components/sensi/SensyBooster';
import skull from '@/assets/sensi-skull.png.asset.json';
import {
  BRANDS, FIRE_MAX, FIRE_MIN, PHONES, SENS_KEYS, canGenerate, incompletePhoneFields, revealedPhoneFields, defaultData, generate, normalize, pickPhone,
  type Device, type SensKey, type SensiData, type Speed, type Style,
} from '@/lib/sensi';

type Profile = { id: string; name: string; data: SensiData; updatedAt: string | null; stored: boolean };
const OTHER = '__other';

/** The fire button is the owner's supplied artwork, shown unchanged. */
function FireButton({ style }: { style?: CSSProperties }) {
  return <img src={fireButtonAsset.url} alt="" aria-hidden="true" draggable={false} className="sensi-fire" style={style} />;
}

/** After each generation the number climbs from zero to its value, so the bar visibly fills up. */
function useCountUp(value: number, run: number, delay: number): [number, boolean] {
  const [shown, setShown] = useState<number | null>(null);
  const target = useRef(value);
  target.current = value;
  useEffect(() => {
    if (!run || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const start = performance.now() + delay;
    setShown(0);
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / 900));
      if (p >= 1) { setShown(null); return; }
      setShown(Math.round(target.current * (1 - Math.pow(1 - p, 3))));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); setShown(null); };
  }, [run, delay]);
  return [shown ?? value, shown !== null];
}

function Row({ label, value, max, active, onFocus, onChange, minus, run, delay }: { label: string; value: number; max: number; active: boolean; onFocus: () => void; onChange: (v: number) => void; minus: string; run: number; delay: number }) {
  const [shown, live] = useCountUp(value, run, delay);
  return (
    <div className="sensi-row" data-active={active} data-live={live} onPointerDown={onFocus}>
      <span className="sensi-row-label">{label}</span>
      <span className="sensi-row-value">{shown}</span>
      <button type="button" className="sensi-minus" aria-label={`${minus}: ${label}`} onClick={() => onChange(Math.max(0, value - 1))}><span aria-hidden="true" /></button>
      <input type="range" className="sensi-range" aria-label={label} min={0} max={max} step={1} value={shown} onFocus={onFocus}
        onChange={(e) => onChange(Number(e.target.value))} style={{ '--p': `${(shown / max) * 100}%` } as CSSProperties} />
    </div>
  );
}

/** Fire button slider drawn like the game's own: name on the left, percent on the right, bar underneath. */
function FireSlider({ label, value, min, max, onChange, run, delay }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; run: number; delay: number }) {
  const [shown, live] = useCountUp(value, run, delay);
  return (
    <label className="sensi-fire-set" data-live={live}>
      <span className="sensi-fire-name">{label}</span>
      <span className="sensi-fire-value">{shown}%</span>
      <input type="range" className="sensi-range sensi-range-big" aria-label={label} min={min} max={max} step={1} value={Math.max(min, shown)}
        onChange={(e) => onChange(Number(e.target.value))} style={{ '--p': `${Math.max(0, ((shown - min) / (max - min)) * 100)}%` } as CSSProperties} />
    </label>
  );
}

const EMBERS = [6, 15, 24, 33, 41, 52, 60, 69, 77, 85, 92, 47];
/** Decorative moving floor and rising sparks behind the page; transform and opacity only. */
function PageEffects() {
  return (
    <div className="sensi-fx" aria-hidden="true">
      <div className="sensi-floor"><div className="sensi-floor-grid" /></div>
      {EMBERS.map((left, i) => <i key={left} className="sensi-ember" style={{ left: `${left}%`, width: 3 + (i % 3) * 2, height: 3 + (i % 3) * 2, animationDuration: `${7 + (i % 5) * 1.7}s`, animationDelay: `${-(i * 1.3)}s`, '--drift': `${(i % 2 ? 1 : -1) * (12 + i * 3)}px` } as CSSProperties} />)}
    </div>
  );
}

function Chips<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly { v: T; l: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="space-y-2">
      <p className="sensi-caption">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => <button key={String(o.v)} type="button" className="sensi-chip" aria-pressed={o.v === value} onClick={() => onChange(o.v)}>{o.l}</button>)}
      </div>
    </div>
  );
}

function Field({ label, complete, visible = true, children }: { label: string; complete: boolean; visible?: boolean; children: ReactNode }) {
  if (!visible) return null;
  return <label className="sensi-field sensi-step-field block space-y-1" data-shown="" data-complete={complete}><span className="sensi-field-heading sensi-caption">{label}<span className="sensi-field-mark" aria-hidden="true">{complete ? '✓' : '*'}</span></span>{children}</label>;
}

function Section({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="sensi-card sensi-reveal"><h2 className="sensi-title">{icon}{title}</h2>{children}</section>;
}

export function SensiPage({ userId }: { userId: string }) {
  const { lang } = useI18n();
  const L = useCallback((ro: string, ru: string) => (lang === 'ru' ? ru : ro), [lang]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [currentId, setCurrentId] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [previous, setPrevious] = useState<string | null>(null);
  const [activeRow, setActiveRow] = useState<SensKey>('general');
  const [run, setRun] = useState(0);
  const [fx, setFx] = useState(false);
  const frame = useRef<HTMLElement>(null);
  const dirty = useRef(new Set<string>());
  const latest = useRef<Profile[]>([]);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  latest.current = profiles;

  const fresh = useCallback((name: string): Profile => ({ id: crypto.randomUUID(), name, data: defaultData(), updatedAt: null, stored: false }), []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data, error } = await supabase.from('sensi_profiles').select('id,name,data,updated_at').order('updated_at', { ascending: false });
      if (!alive) return;
      if (error) { setState('error'); return; }
      const rows: Profile[] = data.map((r) => ({ id: r.id, name: r.name, data: normalize(r.data), updatedAt: r.updated_at, stored: true }));
      const list = rows.length ? rows : [fresh(lang === 'ru' ? 'Мой телефон' : 'Telefonul meu')];
      setProfiles(list); setCurrentId(list[0]?.id ?? ''); setPrevious(rows[0]?.updatedAt ?? null); setState('ready');
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  /** Writes one profile; inserts and updates are separate so the profile limit only applies to new ones. */
  const persist = useCallback((id: string) => {
    const run = async () => {
      const p = latest.current.find((x) => x.id === id);
      if (!p) return true;
      dirty.current.delete(id);
      const body = { name: p.name.trim().slice(0, 40) || 'Profil', data: p.data as unknown as NonNullable<Json> };
      const { error } = p.stored
        ? await supabase.from('sensi_profiles').update(body).eq('id', id)
        : await supabase.from('sensi_profiles').insert({ id, ...body });
      if (error) { dirty.current.add(id); return false; }
      setProfiles((list) => list.map((x) => (x.id === id ? { ...x, stored: true, updatedAt: new Date().toISOString() } : x)));
      return true;
    };
    const next = saving.current.then(run, run);
    saving.current = next;
    return next;
  }, []);

  // Changes are saved by themselves shortly after the last edit, and once more when the page is left.
  useEffect(() => {
    if (state !== 'ready' || !dirty.current.size) return;
    const timer = setTimeout(() => { for (const id of [...dirty.current]) void persist(id); }, 1200);
    return () => clearTimeout(timer);
  }, [profiles, state, persist]);
  useEffect(() => {
    const flush = () => { for (const id of [...dirty.current]) void persist(id); };
    const hidden = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { document.removeEventListener('visibilitychange', hidden); flush(); };
  }, [persist]);

  // Entrance effects start only after the page is ready and never for players who prefer reduced motion.
  useEffect(() => {
    if (state !== 'ready' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setFx(true);
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.setAttribute('data-shown', ''); seen.unobserve(e.target); }
    }, { threshold: 0.05 });
    const start = requestAnimationFrame(() => document.querySelectorAll('.sensi-reveal, .sensi-field').forEach((el) => seen.observe(el)));
    return () => { cancelAnimationFrame(start); seen.disconnect(); };
  }, [state, currentId]);

  const current = profiles.find((p) => p.id === currentId);
  const edit = useCallback((change: (d: SensiData) => SensiData) => {
    dirty.current.add(currentId);
    setProfiles((list) => list.map((p) => (p.id === currentId ? { ...p, data: change(p.data) } : p)));
  }, [currentId]);

  const sensLabel = useMemo<Record<SensKey, string>>(() => ({
    general: L('General', 'Обзор'), redDot: L('Punct roșu', 'Коллиматор'), x2: L('Lunetă 2x', '2x Прицел'), x4: L('Lunetă 4x', '4x Прицел'),
    sniper: L('Lunetă de sniper', 'Снайперский Прицел'), freeLook: L('Buton cameră liberă', 'Кнопка Свободной Камеры'),
  }), [L]);
  const sizeLabel = L('Mărime', 'Размер'), opacityLabel = L('Transparență', 'Прозрачность');
  const fireTitle = L('Butonul de tragere', 'Кнопка огня');

  if (state !== 'ready' || !current) {
    return (
      <main className="sensi-page"><div className="mx-auto max-w-2xl p-4">
        <Link to="/" className="sensi-back" aria-label={L('Înapoi', 'Назад')}><ArrowLeft /></Link>
        <p className="mt-10 text-center text-sm" role="status">{state === 'error' ? L('Setările nu au putut fi încărcate. Verifică internetul și deschide din nou.', 'Не удалось загрузить настройки. Проверь интернет и открой снова.') : L('Se încarcă…', 'Загрузка…')}</p>
      </div></main>
    );
  }

  const d = current.data;
  const missing = incompletePhoneFields(d.device);
  const readyToGenerate = canGenerate(current.name, d.device);
  const revealed = revealedPhoneFields(current.name, d.device);
  const deviceLabels: Record<keyof Device, string> = {
    brand: L('Producător', 'Производитель'),
    model: L('Model', 'Модель'),
    os: L('Sistem', 'Система'),
    hz: L('Reîmprospătare ecran (Hz)', 'Частота экрана (Гц)'),
    fps: L('FPS în joc', 'FPS в игре'),
    screen: L('Ecran (inch)', 'Экран (дюймы)'),
    ram: L('Memorie RAM (GB)', 'Память RAM (ГБ)'),
    dpi: L('DPI fizic (aprox.)', 'Физический DPI (приблиз.)'),
    cpu: L('Procesor', 'Процессор'),
    resolution: L('Rezoluție ecran', 'Разрешение экрана'),
    touch: L('Rată tactilă (Hz)', 'Частота сенсора (Гц)'),
  };
  const remainingLabels = [...(!current.name.trim() ? [L('Numele profilului', 'Название профиля')] : []), ...missing.map((key) => deviceLabels[key])];
  const nextDeviceField = (['brand', 'model', 'os', 'hz', 'fps', 'screen', 'ram', 'dpi', 'cpu', 'resolution', 'touch'] as const).find((key) => missing.includes(key));
  const nextLabel = !current.name.trim() ? L('Numele profilului', 'Название профиля') : nextDeviceField ? deviceLabels[nextDeviceField] : remainingLabels[0];
  const completedCount = 12 - remainingLabels.length;
  const models = PHONES[d.device.brand];
  const known = !!models?.some((m) => m[0] === d.device.model);
  const setDevice = (patch: Partial<Device>) => edit((x) => ({ ...x, device: { ...x.device, ...patch } }));
  const text = () => [
    `FF SENSI · ${current.name}`, [d.device.brand, d.device.model].filter(Boolean).join(' '),
    ...SENS_KEYS.map((k) => `${sensLabel[k]}: ${d.values[k]}`),
    `${fireTitle} · ${sizeLabel}: ${d.fireSize}%`, `${fireTitle} · ${opacityLabel}: ${d.fireOpacity}%`,
  ].filter(Boolean).join('\n');
  const copy = async (value: string, done: string) => {
    try { await navigator.clipboard.writeText(value); toast.success(done); }
    catch { toast.error(L('Copierea nu este disponibilă pe acest telefon', 'Копирование недоступно на этом телефоне')); }
  };
  const when = (iso: string) => new Date(iso).toLocaleString(lang === 'ru' ? 'ru-RU' : 'ro-RO', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  return (
    <main className="sensi-page" data-fx={fx ? 'on' : undefined}>
      <PageEffects />
      <div className="relative mx-auto max-w-2xl space-y-4 px-3 pb-10 pt-3">
        <header className="flex items-center gap-3">
          <Link to="/" className="sensi-back" aria-label={L('Înapoi', 'Назад')}><ArrowLeft /></Link>
          <img src={skull.url} alt="" width={44} height={44} className="h-11 w-11 object-contain" />
          <div className="min-w-0">
            <h1 className="font-display text-xl leading-none tracking-wide">FF <span className="sensi-accent">SENSI</span></h1>
            <p className="sensi-caption truncate">{L('Setări de sensibilitate pentru telefonul tău', 'Настройки чувствительности для твоего телефона')}</p>
          </div>
          <SensyBoosterButton variant="skull" className="ml-auto" />
        </header>

        {previous && (
          <p className="sensi-previous" role="status">
            <History className="h-4 w-4 shrink-0" />
            <span>{L('Aceste setări le-ai folosit anterior', 'Эти настройки ты использовал ранее')} · <span className="opacity-70">{L('salvate', 'сохранено')} {when(previous)}</span></span>
          </p>
        )}

        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label={L('Profiluri', 'Профили')}>
          {profiles.map((p) => <button key={p.id} type="button" role="tab" aria-selected={p.id === currentId} className="sensi-chip shrink-0" aria-pressed={p.id === currentId} onClick={() => setCurrentId(p.id)}>{p.name || 'Profil'}</button>)}
          {profiles.length < 10 && <button type="button" className="sensi-chip shrink-0" aria-label={L('Profil nou', 'Новый профиль')} onClick={() => { const p = fresh(`${L('Profil', 'Профиль')} ${profiles.length + 1}`); setProfiles((l) => [...l, p]); setCurrentId(p.id); dirty.current.add(p.id); }}><Plus className="h-4 w-4" /></button>}
        </div>

        <Section title={L('Telefonul', 'Телефон')} icon={<Target />}>
          <DeviceDetectionDialog labels={deviceLabels} onDetected={(result) => { if (Object.keys(result.device).length) setDevice(result.device); }} />
          <div className="sensi-completion mb-3 mt-3" role="status">
            <div className="sensi-completion-heading"><span>{readyToGenerate ? L('Telefonul este pregătit', 'Телефон готов') : L('Completează un câmp · apare următorul', 'Заполни поле · появится следующее')}</span><strong>{completedCount}/12</strong></div>
            <div className="sensi-completion-track" aria-hidden="true"><span style={{ transform: `scaleX(${completedCount / 12})` }} /></div>
            {!readyToGenerate && <p className="sensi-note">{L('Acum: ', 'Сейчас: ')}{nextLabel}</p>}
          </div>
          <div key={currentId} className="sensi-device-grid grid grid-cols-2 gap-3">
            <div className="col-span-2"><Field label={L('Numele profilului', 'Название профиля')} complete={!!current.name.trim()}>
              <input className="sensi-input" maxLength={40} value={current.name} onChange={(e) => { dirty.current.add(currentId); setProfiles((l) => l.map((p) => (p.id === currentId ? { ...p, name: e.target.value } : p))); }} />
            </Field></div>
            <Field visible={revealed.includes('brand')} label={deviceLabels.brand} complete={!missing.includes('brand')}>
              <select className="sensi-input" value={d.device.brand === '' ? '' : models ? d.device.brand : OTHER}
                onChange={(e) => setDevice({ brand: e.target.value === OTHER ? L('Altul', 'Другой') : e.target.value, model: '' })}>
                <option value="">{L('Alege', 'Выбери')}</option>
                {BRANDS.map((b) => <option key={b} value={b}>{b}</option>)}
                <option value={OTHER}>{!models && d.device.brand && !['Altul', 'Другой'].includes(d.device.brand) ? d.device.brand : L('Alt telefon', 'Другой телефон')}</option>
              </select>
            </Field>
            <Field visible={revealed.includes('model')} label={deviceLabels.model} complete={!missing.includes('model')}>
              {models ? (
                <select className="sensi-input" value={known ? d.device.model : d.device.model ? OTHER : ''}
                  onChange={(e) => edit((x) => ({ ...x, device: e.target.value === OTHER ? { ...x.device, model: L('Alt model', 'Другая модель') } : pickPhone(x.device, x.device.brand, e.target.value) }))}>
                  <option value="">{L('Alege', 'Выбери')}</option>
                  {models.map((m) => <option key={m[0]} value={m[0]}>{m[0]}</option>)}
                  <option value={OTHER}>{L('Alt model', 'Другая модель')}</option>
                </select>
              ) : <input className="sensi-input" maxLength={60} value={d.device.model} placeholder={L('Scrie modelul', 'Напиши модель')} onChange={(e) => setDevice({ model: e.target.value })} />}
            </Field>
            {revealed.includes('model') && models && d.device.model !== '' && !known && <div className="col-span-2"><Field label={L('Modelul exact', 'Точная модель')} complete={!missing.includes('model')}><input className="sensi-input" maxLength={60} value={d.device.model} onChange={(e) => setDevice({ model: e.target.value })} /></Field></div>}
            <Field visible={revealed.includes('os')} label={deviceLabels.os} complete={!missing.includes('os')}>
              <select className="sensi-input" value={d.device.os} onChange={(e) => setDevice({ os: e.target.value as Device['os'] })}>
                <option value="">—</option><option value="android">Android</option><option value="ios">iOS</option>
              </select>
            </Field>
            <Field visible={revealed.includes('hz')} label={deviceLabels.hz} complete={!missing.includes('hz')}>
              <select className="sensi-input" value={d.device.hz} onChange={(e) => setDevice({ hz: e.target.value })}>
                <option value="">—</option>{[60, 90, 120, 144, 165].map((h) => <option key={h} value={h}>{h} {L('Hz', 'Гц')}</option>)}
              </select>
            </Field>
            <Field visible={revealed.includes('fps')} label={deviceLabels.fps} complete={!missing.includes('fps')}>
              <select className="sensi-input" value={d.device.fps} onChange={(e) => setDevice({ fps: e.target.value })}>
                <option value="">—</option>{[30, 45, 60, 90, 120].map((h) => <option key={h} value={h}>{h} FPS</option>)}
              </select>
            </Field>
            <Field visible={revealed.includes('screen')} label={deviceLabels.screen} complete={!missing.includes('screen')}><input className="sensi-input" inputMode="decimal" maxLength={5} value={d.device.screen} onChange={(e) => setDevice({ screen: e.target.value })} /></Field>
            <Field visible={revealed.includes('ram')} label={deviceLabels.ram} complete={!missing.includes('ram')}><input className="sensi-input" inputMode="numeric" maxLength={3} value={d.device.ram} onChange={(e) => setDevice({ ram: e.target.value })} /></Field>
            <Field visible={revealed.includes('dpi')} label={deviceLabels.dpi} complete={!missing.includes('dpi')}><input className="sensi-input" inputMode="numeric" maxLength={4} value={d.device.dpi} onChange={(e) => setDevice({ dpi: e.target.value })} /></Field>
            <Field visible={revealed.includes('cpu')} label={deviceLabels.cpu} complete={!missing.includes('cpu')}><input className="sensi-input" maxLength={40} value={d.device.cpu} onChange={(e) => setDevice({ cpu: e.target.value })} /></Field>
            <Field visible={revealed.includes('resolution')} label={deviceLabels.resolution} complete={!missing.includes('resolution')}><input className="sensi-input" maxLength={12} placeholder="2400×1080" value={d.device.resolution} onChange={(e) => setDevice({ resolution: e.target.value })} /></Field>
            {revealed.includes('touch') && <div className="col-span-2"><Field visible={revealed.includes('touch')} label={deviceLabels.touch} complete={!missing.includes('touch')}><input className="sensi-input" inputMode="numeric" maxLength={4} value={d.device.touch} onChange={(e) => setDevice({ touch: e.target.value })} /></Field></div>}
          </div>
          <p className="sensi-note">{L('La alegerea modelului se completează doar ce se știe sigur (sistem, Hz, ecran). Restul îl scrii tu. Mai mult RAM sau DPI mai mare nu cresc singure sensibilitatea.', 'При выборе модели заполняется только точно известное (система, Гц, экран). Остальное впиши сам. Больше RAM или выше DPI сами не повышают чувствительность.')}</p>
        </Section>

        <Section title={L('Stilul tău de joc', 'Твой стиль игры')} icon={<Crosshair />}>
          <div className="space-y-4">
            <Chips label={L('Degete', 'Пальцы')} value={d.fingers} onChange={(v) => edit((x) => ({ ...x, fingers: v }))} options={([2, 3, 4, 5] as const).map((v) => ({ v, l: `${v}` }))} />
            <Chips<Style> label={L('Stil', 'Стиль')} value={d.style} onChange={(v) => edit((x) => ({ ...x, style: v }))} options={[{ v: 'oneTap', l: L('One Tap în cap', 'Ван-тап в голову') }, { v: 'drag', l: L('Drag în cap', 'Драг в голову') }, { v: 'rush', l: L('Rush', 'Раш') }, { v: 'longRange', l: L('Distanță mare', 'Дальняя дистанция') }, { v: 'balanced', l: L('Echilibrat', 'Сбалансированный') }]} />
            <Chips<Speed> label={L('Sensibilitate', 'Чувствительность')} value={d.speed} onChange={(v) => edit((x) => ({ ...x, speed: v }))} options={[{ v: 'fast', l: L('Rapidă', 'Быстрая') }, { v: 'medium', l: L('Medie', 'Средняя') }, { v: 'slow', l: L('Lentă', 'Медленная') }]} />
            <Chips label={L('Interval în joc', 'Диапазон в игре')} value={d.max} onChange={(v) => edit((x) => ({ ...x, max: v, values: Object.fromEntries(SENS_KEYS.map((k) => [k, Math.round((x.values[k] * v) / x.max)])) as SensiData['values'] }))} options={[{ v: 200 as const, l: '0–200' }, { v: 100 as const, l: '0–100' }]} />
          </div>
          <div id="sensi-completion" className="sensi-completion mt-4" role="status">
            <div className="sensi-completion-heading"><span>{readyToGenerate ? L('Totul este completat · poți genera', 'Всё заполнено · можно генерировать') : L('Completează toate câmpurile', 'Заполни все поля')}</span><strong>{completedCount}/12</strong></div>
            <div className="sensi-completion-track" aria-hidden="true"><span style={{ transform: `scaleX(${completedCount / 12})` }} /></div>
            {!readyToGenerate && <p className="sensi-note">{L('De completat sau corectat: ', 'Заполни или исправь: ')}{remainingLabels.join(' · ')}</p>}
          </div>
          <button type="button" className="sensi-cta mt-4" disabled={!readyToGenerate} aria-describedby="sensi-completion" onClick={() => { if (!canGenerate(current.name, d.device)) return; edit((x) => ({ ...x, ...generate(x), generated: true })); setRun((n) => n + 1); frame.current?.setAttribute('data-shown', ''); frame.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); toast.success(L('Sensibilitate calculată', 'Чувствительность рассчитана')); }}><Sparkles className="h-5 w-5" />{L('Generează sensibilitatea', 'Сгенерировать чувствительность')}</button>
        </Section>

        <section ref={frame} aria-label={L('Sensibilitate', 'Чувствительность')} className="sensi-frame sensi-reveal">
          <div className="sensi-frame-in">
            {run > 0 && <i key={run} className="sensi-flash" aria-hidden="true" />}
            <h2 className="sensi-frame-head"><SlidersHorizontal />{L('Sensibilitate', 'Чувствительность')}<span>0–{d.max}</span></h2>
            <div className="sensi-rows">
              {SENS_KEYS.map((k, i) => <Row key={k} label={sensLabel[k]} value={d.values[k]} max={d.max} active={activeRow === k} onFocus={() => setActiveRow(k)} minus={L('Scade', 'Уменьшить')} run={run} delay={350 + i * 90} onChange={(v) => edit((x) => ({ ...x, values: { ...x.values, [k]: v } }))} />)}
            </div>
            <div className="sensi-fire-line" role="group" aria-label={fireTitle}>
              <span className="sensi-fire-slot"><FireButton style={{ width: `${34 + d.fireSize * 1.2}px`, opacity: Math.max(0.12, d.fireOpacity / 100) }} /></span>
              <div className="sensi-fire-sets">
                <p className="sensi-caption">{fireTitle}</p>
                <FireSlider label={opacityLabel} value={d.fireOpacity} min={0} max={100} run={run} delay={900} onChange={(v) => edit((x) => ({ ...x, fireOpacity: v }))} />
                <FireSlider label={sizeLabel} value={d.fireSize} min={0} max={100} run={run} delay={990} onChange={(v) => edit((x) => ({ ...x, fireSize: Math.max(FIRE_MIN, Math.min(FIRE_MAX, v)) }))} />
              </div>
            </div>
          </div>
          <div className="sensi-actions">
            <button type="button" className="sensi-btn" onClick={() => void copy(text(), L('Setări copiate', 'Настройки скопированы'))}><Copy className="h-4 w-4" />{L('Copiază setările', 'Скопировать настройки')}</button>
            <button type="button" className="sensi-btn sensi-btn-primary" onClick={async () => { const ok = await persist(currentId); if (ok) toast.success(L('Profil salvat', 'Профиль сохранён')); else toast.error(profiles.length >= 10 && !current.stored ? L('Poți avea cel mult 10 profiluri', 'Можно иметь не более 10 профилей') : L('Profilul nu a fost salvat. Încearcă din nou.', 'Профиль не сохранён. Попробуй снова.')); }}><Save className="h-4 w-4" />{L('Salvează profilul', 'Сохранить профиль')}</button>
            <button type="button" className="sensi-btn" disabled={!readyToGenerate} onClick={() => { if (canGenerate(current.name, d.device)) edit((x) => ({ ...x, ...generate(x) })); }}><RotateCcw className="h-4 w-4" />{L('Resetează', 'Сбросить')}</button>
            <button type="button" className="sensi-btn" disabled={profiles.length < 2} onClick={async () => {
              if (!window.confirm(L('Ștergi acest profil?', 'Удалить этот профиль?'))) return;
              dirty.current.delete(currentId);
              if (current.stored) { const { error } = await supabase.from('sensi_profiles').delete().eq('id', currentId); if (error) { toast.error(L('Profilul nu a fost șters', 'Профиль не удалён')); return; } }
              const rest = profiles.filter((p) => p.id !== currentId); setProfiles(rest); setCurrentId(rest[0]?.id ?? '');
            }}><Trash2 className="h-4 w-4" />{L('Șterge profilul', 'Удалить профиль')}</button>
          </div>
        </section>

        <p className="sensi-note px-1">{L('Recomandările sunt estimative. Nu reprezintă o formulă oficială Garena și nu garantează headshot-uri. Aplicația nu modifică jocul: valorile le introduci tu, manual, în setările Free Fire. Tot ce schimbi aici se salvează singur în contul tău.', 'Рекомендации приблизительные. Это не официальная формула Garena, и хедшоты не гарантируются. Приложение не меняет игру: значения ты вводишь сам, вручную, в настройках Free Fire. Всё, что ты меняешь здесь, сохраняется само в твоём аккаунте.')}</p>
      </div>
    </main>
  );
}
