import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, ChevronsDown, ChevronsUp, Copy, Crosshair, History, Move, Plus, RotateCcw, Save, Shield, Sparkles, Target, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { useI18n } from '@/lib/i18n';
import skull from '@/assets/sensi-skull.png.asset.json';
import {
  BRANDS, HUD_KEYS, PHONES, SENS_KEYS, calibrate, defaultData, defaultHud, firePosition, generate, normalize, pickPhone,
  type Device, type Feedback, type HudKey, type SensKey, type SensiData, type Speed, type Style,
} from '@/lib/sensi';

type Profile = { id: string; name: string; data: SensiData; updatedAt: string | null; stored: boolean };
const OTHER = '__other';

function FireGlyph() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="h-[52%] w-[52%]">
      <g transform="rotate(-45 24 24)" fill="currentColor">
        <path d="M24 5c4 5 5.5 9 5.5 13v17h-11V18C18.5 14 20 10 24 5z" />
        <rect x="18.5" y="37" width="11" height="4" />
      </g>
      <path d="M33 21l8-4-4 7 6 1-9 4z" fill="currentColor" opacity=".8" />
    </svg>
  );
}
/** The round fire button with the yellow ring, drawn like the in-game one. */
function FireButton({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <span className={`sensi-fire ${className}`} style={style}><span className="sensi-fire-core"><FireGlyph /></span></span>;
}

function Row({ label, value, max, min = 0, active, onFocus, onChange, minus }: { label: string; value: number; max: number; min?: number; active: boolean; onFocus: () => void; onChange: (v: number) => void; minus: string }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="sensi-row" data-active={active} onPointerDown={onFocus}>
      <span className="sensi-row-label">{label}</span>
      <span className="sensi-row-value">{value}</span>
      <button type="button" className="sensi-minus" aria-label={`${minus}: ${label}`} onClick={() => onChange(Math.max(min, value - 1))}><span aria-hidden="true" /></button>
      <input type="range" className="sensi-range" aria-label={label} min={min} max={max} step={1} value={value} onFocus={onFocus}
        onChange={(e) => onChange(Number(e.target.value))} style={{ '--p': `${pct}%` } as CSSProperties} />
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1"><span className="sensi-caption">{label}</span>{children}</label>;
}

function Section({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="sensi-card"><h2 className="sensi-title">{icon}{title}</h2>{children}</section>;
}

const hudIcon: Record<Exclude<HudKey, 'fire'>, ReactNode> = {
  joystick: <Move />, jump: <ChevronsUp />, crouch: <ChevronsDown />, scope: <Crosshair />, gloo: <Shield />,
};

export function SensiPage({ userId }: { userId: string }) {
  const { lang } = useI18n();
  const L = useCallback((ro: string, ru: string) => (lang === 'ru' ? ru : ro), [lang]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [currentId, setCurrentId] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [previous, setPrevious] = useState<string | null>(null);
  const [activeRow, setActiveRow] = useState<SensKey | 'fire'>('general');
  const [hudPick, setHudPick] = useState<HudKey>('fire');
  const dirty = useRef(new Set<string>());
  const latest = useRef<Profile[]>([]);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const hudBox = useRef<HTMLDivElement>(null);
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

  const current = profiles.find((p) => p.id === currentId);
  const edit = useCallback((change: (d: SensiData) => SensiData) => {
    dirty.current.add(currentId);
    setProfiles((list) => list.map((p) => (p.id === currentId ? { ...p, data: change(p.data) } : p)));
  }, [currentId]);

  const sensLabel = useMemo<Record<SensKey, string>>(() => ({
    general: L('General', 'Обзор'), redDot: L('Punct roșu', 'Коллиматор'), x2: L('Lunetă 2x', '2x Прицел'), x4: L('Lunetă 4x', '4x Прицел'),
    sniper: L('Lunetă de sniper', 'Снайперский Прицел'), freeLook: L('Buton cameră liberă', 'Кнопка Свободной Камеры'),
  }), [L]);
  const hudLabel = useMemo<Record<HudKey, string>>(() => ({
    fire: L('Tragere', 'Огонь'), joystick: L('Joystick', 'Джойстик'), jump: L('Săritură', 'Прыжок'), crouch: L('Aplecare', 'Присесть'),
    scope: L('Lunetă', 'Прицел'), gloo: L('Gloo Wall', 'Gloo Wall'),
  }), [L]);
  const feedbackLabel = useMemo<Record<Feedback | 'fire', string>>(() => ({
    chest: L('Mira rămâne la piept', 'Прицел остаётся на груди'), neck: L('Mira se oprește la gât', 'Прицел останавливается на шее'),
    head: L('Mira ajunge la cap', 'Прицел доходит до головы'), over: L('Mira trece deasupra capului', 'Прицел уходит выше головы'),
    slow: L('Mira se mișcă prea lent', 'Прицел движется слишком медленно'), fast: L('Mira se mișcă prea rapid', 'Прицел движется слишком быстро'),
    fire: L('Mărimea butonului de tragere', 'Размер кнопки огня'),
  }), [L]);

  if (state !== 'ready' || !current) {
    return (
      <main className="sensi-page"><div className="mx-auto max-w-2xl p-4">
        <Link to="/" className="sensi-back" aria-label={L('Înapoi', 'Назад')}><ArrowLeft /></Link>
        <p className="mt-10 text-center text-sm" role="status">{state === 'error' ? L('Setările nu au putut fi încărcate. Verifică internetul și deschide din nou.', 'Не удалось загрузить настройки. Проверь интернет и открой снова.') : L('Se încarcă…', 'Загрузка…')}</p>
      </div></main>
    );
  }

  const d = current.data;
  const models = PHONES[d.device.brand];
  const known = !!models?.some((m) => m[0] === d.device.model);
  const setDevice = (patch: Partial<Device>) => edit((x) => ({ ...x, device: { ...x.device, ...patch } }));
  const snapshot = (x: SensiData, feedback: Feedback | 'fire') => [...x.history, { at: new Date().toISOString(), feedback, values: x.values, fireSize: x.fireSize }].slice(-20);
  const fire = firePosition(d.fingers, d.style);
  const text = () => [
    `FF SENSI · ${current.name}`, [d.device.brand, d.device.model].filter(Boolean).join(' '),
    ...SENS_KEYS.map((k) => `${sensLabel[k]}: ${d.values[k]}`),
    `${feedbackLabel.fire}: ${d.fireSize}%`, `${L('Poziția butonului de tragere', 'Положение кнопки огня')}: X ${fire.x}% · Y ${fire.y}%`,
  ].filter(Boolean).join('\n');
  const copy = async (value: string, done: string) => {
    try { await navigator.clipboard.writeText(value); toast.success(done); }
    catch { toast.error(L('Copierea nu este disponibilă pe acest telefon', 'Копирование недоступно на этом телефоне')); }
  };
  const moveHud = (e: React.PointerEvent, key: HudKey) => {
    const box = hudBox.current?.getBoundingClientRect();
    if (!box) return;
    const x = Math.round(Math.max(0, Math.min(100, ((e.clientX - box.left) / box.width) * 100)) * 10) / 10;
    const y = Math.round(Math.max(0, Math.min(100, ((e.clientY - box.top) / box.height) * 100)) * 10) / 10;
    edit((v) => ({ ...v, hud: { ...v.hud, [key]: { ...v.hud[key], x, y } } }));
  };
  const picked = d.hud[hudPick];
  const setPicked = (patch: Partial<typeof picked>) => edit((v) => ({ ...v, hud: { ...v.hud, [hudPick]: { ...v.hud[hudPick], ...patch } } }));
  const when = (iso: string) => new Date(iso).toLocaleString(lang === 'ru' ? 'ru-RU' : 'ro-RO', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  return (
    <main className="sensi-page">
      <div className="mx-auto max-w-2xl space-y-4 px-3 pb-10 pt-3">
        <header className="flex items-center gap-3">
          <Link to="/" className="sensi-back" aria-label={L('Înapoi', 'Назад')}><ArrowLeft /></Link>
          <img src={skull.url} alt="" width={44} height={44} className="h-11 w-11 object-contain" />
          <div className="min-w-0">
            <h1 className="font-display text-xl leading-none tracking-wide">FF <span className="sensi-accent">SENSI</span></h1>
            <p className="sensi-caption truncate">{L('Setări de sensibilitate pentru telefonul tău', 'Настройки чувствительности для твоего телефона')}</p>
          </div>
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
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><Field label={L('Numele profilului', 'Название профиля')}>
              <input className="sensi-input" maxLength={40} value={current.name} onChange={(e) => { dirty.current.add(currentId); setProfiles((l) => l.map((p) => (p.id === currentId ? { ...p, name: e.target.value } : p))); }} />
            </Field></div>
            <Field label={L('Producător', 'Производитель')}>
              <select className="sensi-input" value={d.device.brand === '' ? '' : models ? d.device.brand : OTHER}
                onChange={(e) => setDevice({ brand: e.target.value === OTHER ? L('Altul', 'Другой') : e.target.value, model: '' })}>
                <option value="">{L('Alege', 'Выбери')}</option>
                {BRANDS.map((b) => <option key={b} value={b}>{b}</option>)}
                <option value={OTHER}>{L('Alt telefon', 'Другой телефон')}</option>
              </select>
            </Field>
            <Field label={L('Model', 'Модель')}>
              {models ? (
                <select className="sensi-input" value={known ? d.device.model : d.device.model ? OTHER : ''}
                  onChange={(e) => edit((x) => ({ ...x, device: e.target.value === OTHER ? { ...x.device, model: L('Alt model', 'Другая модель') } : pickPhone(x.device, x.device.brand, e.target.value) }))}>
                  <option value="">{L('Alege', 'Выбери')}</option>
                  {models.map((m) => <option key={m[0]} value={m[0]}>{m[0]}</option>)}
                  <option value={OTHER}>{L('Alt model', 'Другая модель')}</option>
                </select>
              ) : <input className="sensi-input" maxLength={60} value={d.device.model} placeholder={L('Scrie modelul', 'Напиши модель')} onChange={(e) => setDevice({ model: e.target.value })} />}
            </Field>
            {models && d.device.model !== '' && !known && <div className="col-span-2"><Field label={L('Modelul exact', 'Точная модель')}><input className="sensi-input" maxLength={60} value={d.device.model} onChange={(e) => setDevice({ model: e.target.value })} /></Field></div>}
            <Field label={L('Sistem', 'Система')}>
              <select className="sensi-input" value={d.device.os} onChange={(e) => setDevice({ os: e.target.value as Device['os'] })}>
                <option value="">—</option><option value="android">Android</option><option value="ios">iOS</option>
              </select>
            </Field>
            <Field label={L('Reîmprospătare ecran (Hz)', 'Частота экрана (Гц)')}>
              <select className="sensi-input" value={d.device.hz} onChange={(e) => setDevice({ hz: e.target.value })}>
                <option value="">—</option>{[60, 90, 120, 144, 165].map((h) => <option key={h} value={h}>{h} Hz</option>)}
              </select>
            </Field>
            <Field label={L('FPS în joc', 'FPS в игре')}>
              <select className="sensi-input" value={d.device.fps} onChange={(e) => setDevice({ fps: e.target.value })}>
                <option value="">—</option>{[30, 45, 60, 90, 120].map((h) => <option key={h} value={h}>{h} FPS</option>)}
              </select>
            </Field>
            <Field label={L('Ecran (inch)', 'Экран (дюймы)')}><input className="sensi-input" inputMode="decimal" maxLength={5} value={d.device.screen} onChange={(e) => setDevice({ screen: e.target.value })} /></Field>
            <Field label={L('Memorie RAM (GB)', 'Память RAM (ГБ)')}><input className="sensi-input" inputMode="numeric" maxLength={3} value={d.device.ram} onChange={(e) => setDevice({ ram: e.target.value })} /></Field>
            <Field label={L('DPI actual', 'Текущий DPI')}><input className="sensi-input" inputMode="numeric" maxLength={4} value={d.device.dpi} onChange={(e) => setDevice({ dpi: e.target.value })} /></Field>
            <Field label={L('Procesor', 'Процессор')}><input className="sensi-input" maxLength={40} value={d.device.cpu} onChange={(e) => setDevice({ cpu: e.target.value })} /></Field>
            <Field label={L('Rezoluție ecran', 'Разрешение экрана')}><input className="sensi-input" maxLength={12} placeholder="2400×1080" value={d.device.resolution} onChange={(e) => setDevice({ resolution: e.target.value })} /></Field>
            <div className="col-span-2"><Field label={L('Rată tactilă (Hz), dacă o știi', 'Частота сенсора (Гц), если знаешь')}><input className="sensi-input" inputMode="numeric" maxLength={4} value={d.device.touch} onChange={(e) => setDevice({ touch: e.target.value })} /></Field></div>
          </div>
          <p className="sensi-note">{L('La alegerea modelului se completează doar ce se știe sigur (sistem, Hz, ecran). Restul îl scrii tu. Mai mult RAM sau DPI mai mare nu cresc singure sensibilitatea.', 'При выборе модели заполняется только точно известное (система, Гц, экран). Остальное впиши сам. Больше RAM или выше DPI сами не повышают чувствительность.')}</p>
        </Section>

        <Section title={L('Stilul tău de joc', 'Твой стиль игры')} icon={<Crosshair />}>
          <div className="space-y-4">
            <Chips label={L('Degete', 'Пальцы')} value={d.fingers} onChange={(v) => edit((x) => ({ ...x, fingers: v }))} options={([2, 3, 4, 5] as const).map((v) => ({ v, l: `${v}` }))} />
            <Chips<Style> label={L('Stil', 'Стиль')} value={d.style} onChange={(v) => edit((x) => ({ ...x, style: v }))} options={[{ v: 'oneTap', l: 'One Tap Headshot' }, { v: 'drag', l: 'Drag Headshot' }, { v: 'rush', l: 'Rush' }, { v: 'longRange', l: 'Long Range' }, { v: 'balanced', l: 'Balanced' }]} />
            <Chips<Speed> label={L('Sensibilitate', 'Чувствительность')} value={d.speed} onChange={(v) => edit((x) => ({ ...x, speed: v }))} options={[{ v: 'fast', l: L('Rapidă', 'Быстрая') }, { v: 'medium', l: L('Medie', 'Средняя') }, { v: 'slow', l: L('Lentă', 'Медленная') }]} />
            <Chips label={L('Interval în joc', 'Диапазон в игре')} value={d.max} onChange={(v) => edit((x) => ({ ...x, max: v, values: Object.fromEntries(SENS_KEYS.map((k) => [k, Math.round((x.values[k] * v) / x.max)])) as SensiData['values'] }))} options={[{ v: 200 as const, l: '0–200' }, { v: 100 as const, l: '0–100' }]} />
          </div>
          <button type="button" className="sensi-cta mt-4" onClick={() => { edit((x) => ({ ...x, ...generate(x), generated: true, history: snapshot(x, 'head') })); toast.success(L('Sensibilitate calculată', 'Чувствительность рассчитана')); }}><Sparkles className="h-5 w-5" />GENERATE SENSITIVITY</button>
        </Section>

        <section aria-label={L('Sensibilitate', 'Чувствительность')}>
          <div className="sensi-rows">
            {SENS_KEYS.map((k) => <Row key={k} label={sensLabel[k]} value={d.values[k]} max={d.max} active={activeRow === k} onFocus={() => setActiveRow(k)} minus={L('Scade', 'Уменьшить')} onChange={(v) => edit((x) => ({ ...x, values: { ...x.values, [k]: v } }))} />)}
            <Row label={`${feedbackLabel.fire} (%)`} value={d.fireSize} min={20} max={100} active={activeRow === 'fire'} onFocus={() => setActiveRow('fire')} minus={L('Scade', 'Уменьшить')} onChange={(v) => edit((x) => ({ ...x, fireSize: v }))} />
          </div>
          <div className="mt-3 flex items-center gap-4 px-1">
            <FireButton style={{ width: `${40 + d.fireSize * 0.56}px` }} />
            <p className="text-sm">{L('Poziție recomandată a butonului de tragere', 'Рекомендуемое положение кнопки огня')}: <strong className="sensi-accent">X {fire.x}% · Y {fire.y}%</strong><br /><span className="sensi-caption">{L('măsurat din colțul stânga-sus al ecranului ținut pe lat', 'от левого верхнего угла экрана в альбомном положении')}</span></p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className="sensi-btn" onClick={() => void copy(text(), L('Setări copiate', 'Настройки скопированы'))}><Copy className="h-4 w-4" />COPY SETTINGS</button>
            <button type="button" className="sensi-btn sensi-btn-primary" onClick={async () => { const ok = await persist(currentId); if (ok) toast.success(L('Profil salvat', 'Профиль сохранён')); else toast.error(profiles.length >= 10 && !current.stored ? L('Poți avea cel mult 10 profiluri', 'Можно иметь не более 10 профилей') : L('Profilul nu a fost salvat. Încearcă din nou.', 'Профиль не сохранён. Попробуй снова.')); }}><Save className="h-4 w-4" />SAVE PROFILE</button>
            <button type="button" className="sensi-btn" onClick={() => edit((x) => ({ ...x, ...generate(x), history: snapshot(x, 'head') }))}><RotateCcw className="h-4 w-4" />RESET</button>
            <button type="button" className="sensi-btn" disabled={profiles.length < 2} onClick={async () => {
              if (!window.confirm(L('Ștergi acest profil?', 'Удалить этот профиль?'))) return;
              dirty.current.delete(currentId);
              if (current.stored) { const { error } = await supabase.from('sensi_profiles').delete().eq('id', currentId); if (error) { toast.error(L('Profilul nu a fost șters', 'Профиль не удалён')); return; } }
              const rest = profiles.filter((p) => p.id !== currentId); setProfiles(rest); setCurrentId(rest[0]?.id ?? '');
            }}><Trash2 className="h-4 w-4" />{L('Șterge profilul', 'Удалить профиль')}</button>
          </div>
        </section>

        <Section title="SMART CALIBRATION" icon={<Target />}>
          <p className="sensi-note mb-3">{L('Joacă un meci cu setările de mai sus, apoi alege ce ai observat. Fiecare apăsare schimbă puțin (2–5%) doar valorile potrivite. Testează separat sensibilitatea și mărimea butonului de tragere.', 'Сыграй матч с настройками выше, затем выбери, что заметил. Каждое нажатие немного (2–5%) меняет только нужные значения. Чувствительность и размер кнопки огня проверяй отдельно.')}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(['chest', 'neck', 'head', 'over', 'slow', 'fast'] as const).map((f) => (
              <button key={f} type="button" className="sensi-btn justify-start text-left" onClick={() => {
                if (f === 'head') { toast.success(L('Perfect — păstrează aceste setări', 'Отлично — оставь эти настройки')); return; }
                edit((x) => ({ ...x, history: snapshot(x, f), values: calibrate(x.values, f, x.max) }));
                toast.success(f === 'over' || f === 'fast' ? L('Sensibilitate redusă puțin', 'Чувствительность немного снижена') : L('Sensibilitate mărită puțin', 'Чувствительность немного повышена'));
              }}>{feedbackLabel[f]}</button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className="sensi-btn" onClick={() => edit((x) => ({ ...x, history: snapshot(x, 'fire'), fireSize: Math.max(20, x.fireSize - 3) }))}>{L('Buton tragere mai mic', 'Кнопка огня меньше')}</button>
            <button type="button" className="sensi-btn" onClick={() => edit((x) => ({ ...x, history: snapshot(x, 'fire'), fireSize: Math.min(100, x.fireSize + 3) }))}>{L('Buton tragere mai mare', 'Кнопка огня больше')}</button>
          </div>
          <button type="button" className="sensi-btn mt-3 w-full" disabled={!d.history.length} onClick={() => edit((x) => { const last = x.history[x.history.length - 1]; return last ? { ...x, values: last.values, fireSize: last.fireSize, history: x.history.slice(0, -1) } : x; })}><Undo2 className="h-4 w-4" />{L('Revino la setările precedente', 'Вернуть предыдущие настройки')}</button>
          {d.history.length > 0 && (
            <ol className="mt-3 space-y-1 text-xs" aria-label={L('Istoric calibrări', 'История калибровок')}>
              {[...d.history].reverse().slice(0, 5).map((h, i) => <li key={`${h.at}${i}`} className="flex justify-between gap-3 opacity-80"><span>{h.feedback === 'head' ? L('Recalculare', 'Пересчёт') : feedbackLabel[h.feedback]}</span><span className="shrink-0">{when(h.at)}</span></li>)}
            </ol>
          )}
        </Section>

        <Section title={L('Simulator HUD', 'Симулятор HUD')} icon={<Move />}>
          <p className="sensi-note mb-3">{L('Trage butoanele pe ecran. Coordonatele sunt în procente, ca să se potrivească pe orice rezoluție.', 'Перетаскивай кнопки по экрану. Координаты в процентах, чтобы подходили к любому разрешению.')}</p>
          <div ref={hudBox} className="sensi-hud">
            {HUD_KEYS.map((k) => {
              const b = d.hud[k];
              const style: CSSProperties = { left: `${b.x}%`, top: `${b.y}%`, width: `${b.size * 0.19}%`, opacity: b.opacity / 100 };
              return (
                <button key={k} type="button" className="sensi-hud-btn" data-picked={hudPick === k} style={style} aria-label={`${hudLabel[k]} · X ${b.x}% · Y ${b.y}%`}
                  onPointerDown={(e) => { setHudPick(k); e.currentTarget.setPointerCapture(e.pointerId); }}
                  onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) moveHud(e, k); }}>
                  {k === 'fire' ? <FireButton className="!w-full" /> : <span className="sensi-hud-plain">{hudIcon[k]}</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">{HUD_KEYS.map((k) => <button key={k} type="button" className="sensi-chip" aria-pressed={hudPick === k} onClick={() => setHudPick(k)}>{hudLabel[k]}</button>)}</div>
          <p className="mt-3 text-sm">{hudLabel[hudPick]}: <strong className="sensi-accent">X {picked.x}% · Y {picked.y}%</strong></p>
          <div className="sensi-rows mt-2">
            <Row label={L('Mărime', 'Размер')} value={picked.size} min={20} max={100} active={false} onFocus={() => {}} minus={L('Scade', 'Уменьшить')} onChange={(v) => setPicked({ size: v })} />
            <Row label={L('Transparență', 'Прозрачность')} value={picked.opacity} min={20} max={100} active={false} onFocus={() => {}} minus={L('Scade', 'Уменьшить')} onChange={(v) => setPicked({ opacity: v })} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className="sensi-btn" onClick={() => void copy(JSON.stringify({ profile: current.name, hud: d.hud }, null, 2), L('HUD copiat', 'HUD скопирован'))}><Copy className="h-4 w-4" />{L('Exportă HUD', 'Экспорт HUD')}</button>
            <button type="button" className="sensi-btn" onClick={() => edit((x) => ({ ...x, hud: defaultHud() }))}><RotateCcw className="h-4 w-4" />{L('HUD inițial', 'Исходный HUD')}</button>
          </div>
        </Section>

        <p className="sensi-note px-1">{L('Recomandările sunt estimative. Nu reprezintă o formulă oficială Garena și nu garantează headshot-uri. Aplicația nu modifică jocul: valorile le introduci tu, manual, în setările Free Fire. Tot ce schimbi aici se salvează singur în contul tău.', 'Рекомендации приблизительные. Это не официальная формула Garena, и хедшоты не гарантируются. Приложение не меняет игру: значения ты вводишь сам, вручную, в настройках Free Fire. Всё, что ты меняешь здесь, сохраняется само в твоём аккаунте.')}</p>
      </div>
    </main>
  );
}
