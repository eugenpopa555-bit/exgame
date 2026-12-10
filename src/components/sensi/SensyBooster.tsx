import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Lock, LockOpen, Target } from 'lucide-react';
import { toast } from 'sonner';
import skull from '@/assets/sensi-skull.png.asset.json';
import intro from '@/assets/sensi-intro.mp4.asset.json';
import { isTap, launcherPixels, launcherSpot, parseLauncherSpot, type LauncherSpot } from '@/lib/radial-menu';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { BOOSTER_DEFAULT, BOOSTER_RANGE, boostMove, limitEnd, normalizeBooster, smoothFactor, type Booster, type BoosterNumber } from '@/lib/sensy-booster';
import { boosterNative, boosterNativeAvailable } from '@/lib/sensy-booster-native';

type T = (ro: string, ru: string) => string;

const SKULL_SIZE = 60;
const SKULL_SPOT_DEFAULT: LauncherSpot = { x: 1, y: 0.08 };

// The opening clip is fetched whole as soon as FF SENSI opens, so it never buffers; until it is ready the panel opens without it.
let introUrl: string | null = null;
let introLoading = false;
function preloadIntro() {
  if (introUrl || introLoading) return;
  introLoading = true;
  fetch(intro.url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('intro')))).then((b) => { introUrl = URL.createObjectURL(b); }).catch(() => undefined).finally(() => { introLoading = false; });
}

function BoosterIntro({ src, label, onDone }: { src: string; label: string; onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLeaving(true), 4500); return () => clearTimeout(t); }, []);
  useEffect(() => { if (!leaving) return; const t = setTimeout(onDone, 320); return () => clearTimeout(t); }, [leaving, onDone]);
  return (
    <button type="button" className="booster-intro" data-leaving={leaving || undefined} aria-label={label} onClick={() => setLeaving(true)}>
      <video src={src} autoPlay muted playsInline disablePictureInPicture width={1280} height={840} onEnded={() => setLeaving(true)} onError={() => setLeaving(true)} />
    </button>
  );
}

/** Settings keeps the red target; FF SENSI uses the owner's skull artwork as a movable button on the right. */
export function SensyBoosterButton({ className = '', variant = 'target' }: { className?: string; variant?: 'target' | 'skull' }) {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [clip, setClip] = useState<string | null>(null);
  const endClip = useCallback(() => setClip(null), []);
  const isSkull = variant === 'skull';

  // The skull can be dragged anywhere; only its place on this device is remembered.
  const spotKey = `ex-sensi-skull-spot:${userId ?? ''}`;
  const [spot, setSpot] = useState<LauncherSpot>(SKULL_SPOT_DEFAULT);
  const [view, setView] = useState<{ w: number; h: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const carry = useRef<{ pointer: number; x: number; y: number; ox: number; oy: number; moved: boolean; spot: LauncherSpot } | null>(null);
  const skipClick = useRef(false);
  useEffect(() => {
    if (!isSkull) return;
    preloadIntro();
    try { setSpot(parseLauncherSpot(localStorage.getItem(spotKey)) ?? SKULL_SPOT_DEFAULT); } catch { setSpot(SKULL_SPOT_DEFAULT); }
    const fit = () => setView({ w: window.innerWidth, h: window.innerHeight });
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [isSkull, spotKey]);

  if (!userId) return null;
  const title = lang === 'ru' ? 'Открыть EX SENSY BOOSTER PRO' : 'Deschide EX SENSY BOOSTER PRO';
  const panel = open && createPortal(<>
    <BoosterPanel userId={userId} onClose={() => { setOpen(false); setClip(null); }} />
    {clip && <BoosterIntro src={clip} label={lang === 'ru' ? 'Пропустить' : 'Sari peste'} onDone={endClip} />}
  </>, document.body);

  if (!isSkull) return <>
    <button type="button" className={`booster-entry ${className}`} aria-label="EX SENSY BOOSTER PRO" title={title} onClick={() => setOpen(true)}><Target aria-hidden /></button>
    {panel}
  </>;

  const at = view ? launcherPixels(spot, view.w, view.h, SKULL_SIZE) : null;
  const drop = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const c = carry.current; if (!c || c.pointer !== e.pointerId) return;
    carry.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!c.moved) return;
    skipClick.current = true;
    setDragging(false);
    setSpot(c.spot);
    try { localStorage.setItem(spotKey, JSON.stringify(c.spot)); } catch { /* Storage is optional. */ }
  };
  const show = () => {
    if (skipClick.current) { skipClick.current = false; return; }
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setClip(calm ? null : introUrl);
    setOpen(true);
  };
  return <>
    {at && createPortal(
      <div ref={holder} className={`booster-skull-holder ${dragging ? 'is-dragging' : ''}`} style={{ transform: `translate3d(${at.x}px, ${at.y}px, 0)` }} hidden={open}>
        <button type="button" className="booster-entry booster-entry-skull" style={{ width: SKULL_SIZE, height: SKULL_SIZE }} aria-label="EX SENSY BOOSTER PRO" title={title}
          onClick={show}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            skipClick.current = false;
            carry.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, ox: at.x, oy: at.y, moved: false, spot };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const c = carry.current; if (!c || c.pointer !== e.pointerId) return;
            const dx = e.clientX - c.x, dy = e.clientY - c.y;
            if (!c.moved) { if (isTap(dx, dy)) return; c.moved = true; setDragging(true); }
            c.spot = launcherSpot(c.ox + dx, c.oy + dy, window.innerWidth, window.innerHeight, SKULL_SIZE);
            const next = launcherPixels(c.spot, window.innerWidth, window.innerHeight, SKULL_SIZE);
            if (holder.current) holder.current.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
          }}
          onPointerUp={drop} onPointerCancel={drop}>
          <img src={skull.url} alt="" width={54} height={54} draggable={false} />
        </button>
      </div>, document.body)}
    {panel}
  </>;
}

function Bar({ label, value, unit, name, onChange, hint }: { label: string; value: number; unit: string; name: BoosterNumber; onChange: (v: number) => void; hint?: string }) {
  const [min, max] = BOOSTER_RANGE[name];
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <label className="booster-bar">
      <span className="booster-bar-head"><span>{label}</span><b>{hint ?? `${value}${unit}`}</b></span>
      <input type="range" aria-label={label} min={min} max={max} step={1} value={value} style={{ '--fill': `${fill}%` } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function BoosterPanel({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { lang } = useI18n();
  const L: T = useCallback((ro, ru) => (lang === 'ru' ? ru : ro), [lang]);
  const [s, setS] = useState<Booster>(BOOSTER_DEFAULT);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [native] = useState(boosterNativeAvailable);
  const latest = useRef(s);
  latest.current = s;
  const dirty = useRef(false);

  // Load the player's saved settings; on Android also take the position chosen over the game.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data, error } = await supabase.from('sensy_booster_settings').select('data').eq('user_id', userId).maybeSingle();
      if (!alive) return;
      if (error) { toast.error(L('Setările nu au putut fi încărcate', 'Не удалось загрузить настройки')); setSaved('error'); return; }
      let next = normalizeBooster(data?.data);
      if (native) {
        try {
          const st = await boosterNative.status();
          if (!alive) return;
          if (st.running && typeof st.x === 'number' && typeof st.y === 'number') { next = normalizeBooster({ ...next, x: st.x, y: st.y, locked: st.locked ?? next.locked }); dirty.current = true; }
          if (!st.running && next.enabled) { next = { ...next, enabled: false }; }
        } catch { /* the over-game button is optional */ }
      }
      setS(next);
      setLoaded(true);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const persist = useCallback(async () => {
    if (!dirty.current) return;
    dirty.current = false;
    setSaved('saving');
    const { error } = await supabase.from('sensy_booster_settings').upsert({ user_id: userId, data: latest.current, updated_at: new Date().toISOString() });
    if (error) { dirty.current = true; setSaved('error'); } else setSaved('saved');
  }, [userId]);

  useEffect(() => {
    if (!loaded || !dirty.current) return;
    const timer = setTimeout(() => void persist(), 700);
    return () => clearTimeout(timer);
  }, [s, loaded, persist]);
  useEffect(() => () => { void persist(); }, [persist]);

  const edit = (patch: Partial<Booster>) => {
    if (!loaded) return;
    dirty.current = true;
    const next = { ...latest.current, ...patch };
    setS(next);
    if (native && next.enabled) void boosterNative.update({ ...next, lang }).catch(() => undefined);
  };

  const toggleEnabled = async () => {
    const on = !s.enabled;
    if (native) {
      try {
        if (on) {
          const st = await boosterNative.status();
          if (!st.permission) {
            await boosterNative.requestPermission();
            toast.message(L('Permite „Afișare peste alte aplicații” pentru EX GAMING, apoi activează din nou.', 'Разреши «Поверх других приложений» для EX GAMING и включи снова.'));
            return;
          }
          await boosterNative.show({ ...s, enabled: true, lang });
        } else await boosterNative.hide();
      } catch { toast.error(L('Butonul peste joc nu a pornit', 'Кнопка поверх игры не запустилась')); return; }
    }
    edit({ enabled: on });
  };

  // Practice area: move the button while unlocked; when locked, a drag shows the boosted movement.
  const area = useRef<HTMLDivElement>(null);
  const aim = useRef<HTMLSpanElement>(null);
  const finger = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ sx: number; sy: number; tx: number; ty: number; cx: number; cy: number; raf: number; held: boolean } | null>(null);
  const [aiming, setAiming] = useState(false);
  useEffect(() => () => { if (drag.current) cancelAnimationFrame(drag.current.raf); }, []);

  const place = (e: ReactPointerEvent) => {
    const box = area.current?.getBoundingClientRect();
    if (!box) return;
    edit({ x: Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)), y: Math.max(0, Math.min(1, (e.clientY - box.top) / box.height)) });
  };
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!s.locked) { drag.current = { sx: 0, sy: 0, tx: 0, ty: 0, cx: 0, cy: 0, raf: 0, held: true }; return; }
    if (!s.enabled) return;
    const d = { sx: e.clientX, sy: e.clientY, tx: 0, ty: 0, cx: 0, cy: 0, raf: 0, held: true };
    drag.current = d;
    setAiming(true);
    const step = () => {
      const k = smoothFactor(latest.current.smooth);
      d.cx += (d.tx - d.cx) * k; d.cy += (d.ty - d.cy) * k;
      if (aim.current) aim.current.style.transform = `translate(${d.cx}px, ${d.cy}px)`;
      if (!d.held && Math.hypot(d.cx, d.cy) < 0.5) { setAiming(false); drag.current = null; return; }
      d.raf = requestAnimationFrame(step);
    };
    d.raf = requestAnimationFrame(step);
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d?.held) return;
    if (!s.locked) { place(e); return; }
    const rawX = e.clientX - d.sx, rawY = e.clientY - d.sy;
    const out = boostMove(rawX, rawY, latest.current);
    d.tx = out.x; d.ty = out.y;
    if (finger.current) finger.current.style.transform = `translate(${rawX}px, ${rawY}px)`;
  };
  const up = () => {
    const d = drag.current;
    if (!d) return;
    d.held = false; d.tx = 0; d.ty = 0;
    if (!s.locked) drag.current = null;
    if (finger.current) finger.current.style.transform = 'translate(0px, 0px)';
  };

  const end = limitEnd(s);
  const angleHint = s.angle === 0 ? L('vertical', 'вертикально') : s.angle < 0 ? `${-s.angle}° ${L('stânga', 'влево')}` : `${s.angle}° ${L('dreapta', 'вправо')}`;
  const status = saved === 'saving' ? L('Se salvează…', 'Сохранение…') : saved === 'error' ? L('Nesalvat · reîncearcă', 'Не сохранено · повтори') : L('Salvare automată', 'Автосохранение');

  return (
    <div className="booster-panel" role="dialog" aria-modal="true" aria-label="EX SENSY BOOSTER PRO">
      <div className="booster-scroll">
        <header className="booster-head">
          <button type="button" className="booster-icon" aria-label={L('Înapoi', 'Назад')} onClick={onClose}><ArrowLeft /></button>
          <div className="min-w-0">
            <h2 className="font-display truncate text-lg leading-none tracking-wide">EX SENSY <span className="booster-red">BOOSTER PRO</span></h2>
            <p className="booster-note mt-1" role="status" data-state={saved}>{status}</p>
          </div>
          <button type="button" role="switch" aria-checked={s.enabled} aria-label={L('Activează Sensy Booster', 'Включить Sensy Booster')} className="booster-switch" disabled={!loaded} onClick={() => void toggleEnabled()}><span /></button>
        </header>

        <section className="booster-card">
          <div className="flex items-center justify-between gap-3">
            <p className="booster-title">{L('Zonă de test', 'Тестовая зона')}</p>
            <button type="button" className="booster-lock" aria-pressed={s.locked} disabled={!loaded} onClick={() => edit({ locked: !s.locked })}>
              {s.locked ? <Lock aria-hidden /> : <LockOpen aria-hidden />}
              {s.locked ? L('Blocat', 'Закреплено') : L('Deblocat', 'Свободно')}
            </button>
          </div>
          <div ref={area} className="booster-area" data-on={s.enabled || undefined}>
            <div className="booster-anchor" style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}>
              {s.maxDrag > 0 && <svg className="booster-limit" aria-hidden width="1" height="1" overflow="visible">
                <line x1="0" y1="0" x2={end.x} y2={end.y} />
                <circle cx={end.x} cy={end.y} r="5" />
              </svg>}
              {aiming && <><span ref={finger} className="booster-finger" aria-hidden /><span ref={aim} className="booster-aim" aria-hidden /></>}
              <button type="button" className="booster-float" data-locked={s.locked || undefined}
                aria-label={s.locked ? L('Buton plutitor blocat: trage pentru a testa', 'Кнопка закреплена: тяни для теста') : L('Buton plutitor: trage pentru a-l muta', 'Плавающая кнопка: перетащи')}
                style={{ width: s.size, height: s.size, opacity: s.opacity / 100 }}
                onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><i /></button>
            </div>
          </div>
          <p className="booster-note">
            {!s.locked ? L('Trage butonul unde vrei, apoi apasă lacătul ca să rămână fix.', 'Перетащи кнопку куда нужно и нажми замок, чтобы закрепить.')
              : s.enabled ? L('Trage de pe buton: punctul roșu arată mișcarea amplificată, cel gri degetul tău. Linia este limita maximă.', 'Тяни от кнопки: красная точка — усиленное движение, серая — твой палец. Линия — максимальный предел.')
                : L('Activează Sensy Booster din dreapta sus ca să testezi mișcarea.', 'Включи Sensy Booster справа вверху, чтобы проверить движение.')}
          </p>
          {native && (
            <p className="booster-note">
              {L('Peste joc apare și un cerc cu craniu: apasă-l ca să blochezi, să deblochezi sau să oprești ținta direct de acolo, fără să intri în EX GAME.',
                'Поверх игры появляется круг с черепом: нажми на него, чтобы закрепить, разблокировать или выключить цель прямо там, не открывая EX GAME.')}
            </p>
          )}
        </section>

        <section className="booster-card">
          <p className="booster-title">{L('Buton plutitor', 'Плавающая кнопка')}</p>
          <Bar name="size" label={L('Dimensiune', 'Размер')} unit="" value={s.size} onChange={(v) => edit({ size: v })} />
          <Bar name="opacity" label={L('Transparență', 'Прозрачность')} unit="%" value={s.opacity} onChange={(v) => edit({ opacity: v })} />
        </section>

        <section className="booster-card">
          <p className="booster-title">{L('Sensibilitate', 'Чувствительность')}</p>
          <Bar name="sensX" label="Sensitivity X" unit="%" value={s.sensX} onChange={(v) => edit({ sensX: v })} />
          <Bar name="sensY" label="Sensitivity Y" unit="%" value={s.sensY} onChange={(v) => edit({ sensY: v })} />
        </section>

        <section className="booster-card">
          <p className="booster-title">Drag</p>
          <Bar name="dragPower" label={`Drag Power · ${L('intensitatea ridicării', 'сила подъёма')}`} unit="%" value={s.dragPower} onChange={(v) => edit({ dragPower: v })} />
          <Bar name="maxDrag" label={`Max Drag Limit · ${L('distanța maximă', 'макс. дистанция')}`} unit="" value={s.maxDrag} hint={s.maxDrag === 0 ? L('fără limită', 'без предела') : `${s.maxDrag}`} onChange={(v) => edit({ maxDrag: v })} />
          <Bar name="angle" label={`Drag Angle · ${L('direcția', 'направление')}`} unit="°" value={s.angle} hint={angleHint} onChange={(v) => edit({ angle: v })} />
          <Bar name="smooth" label={`Smoothness · ${L('fluiditate', 'плавность')}`} unit="%" value={s.smooth} onChange={(v) => edit({ smooth: v })} />
        </section>

        <p className="booster-note px-1 pb-4">
          {native
            ? L('Când este activ, butonul apare și peste alte aplicații: îl așezi peste butonul de împușcare, apoi îl blochezi din notificare. Acolo este doar un reper vizual, nu schimbă atingerile din joc.', 'Когда включено, кнопка видна и поверх других приложений: поставь её на кнопку стрельбы и закрепи из уведомления. Там это только визуальный ориентир, касания в игре он не меняет.')
            : L('Butonul peste alte aplicații apare doar în aplicația de Android, după actualizare. Aici poți regla și testa totul în zona de test.', 'Кнопка поверх других приложений есть только в приложении для Android после обновления. Здесь можно всё настроить и проверить в тестовой зоне.')}
        </p>
      </div>
    </div>
  );
}
