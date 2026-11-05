import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Crown, GripHorizontal, MapPin, Users, X } from "lucide-react";
import { clanProfile } from "@/lib/guild.functions";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { StoredAvatar } from "./Img";
import { FfProfileDialog, type FfProfileTarget } from "./FfProfile";

export function ClanProfileDialog({ guildId, onClose }: { guildId: string; onClose: () => void }) {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const load = useServerFn(clanProfile);
  const [clan, setClan] = useState<Awaited<ReturnType<typeof clanProfile>>>(null);
  const [loading, setLoading] = useState(true);
  const [leader, setLeader] = useState<FfProfileTarget | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const offset = useRef({ x: 0, y: 0 });
  useEffect(() => {
    let live = true;
    void load({ data: { guildId } }).then((r) => { if (live) setClan(r); }).catch(() => {}).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [guildId, load]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !leader) onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [leader, onClose]);
  return createPortal(<>
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-background/85 p-4 backdrop-blur-sm" onClick={onClose}>
      <div ref={panel} role="dialog" aria-label={ru ? "Профиль клана" : "Profilul clanului"} className="ff-clan-window no-scrollbar max-h-[88dvh] w-full max-w-[320px] overflow-y-auto rounded-lg" onClick={(e) => e.stopPropagation()}>
        <div className="ff-clan-drag flex items-center justify-between gap-2 px-3 py-2" aria-label={ru ? "Переместить окно" : "Mută fereastra"}
          onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button")) return; drag.current = { x: e.clientX, y: e.clientY, dx: offset.current.x, dy: offset.current.y }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => {
            const start = drag.current;
            const el = panel.current;
            if (!start || !el) return;
            const mx = Math.max(0, (window.innerWidth - el.offsetWidth) / 2 - 8);
            const my = Math.max(0, (window.innerHeight - el.offsetHeight) / 2 - 8);
            offset.current = { x: Math.max(-mx, Math.min(mx, start.dx + e.clientX - start.x)), y: Math.max(-my, Math.min(my, start.dy + e.clientY - start.y)) };
            el.style.transform = `translate(${offset.current.x}px, ${offset.current.y}px)`;
          }}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
          <span className="min-w-0 truncate text-[11px] text-muted-foreground">ID: {guildId}</span><GripHorizontal className="h-4 w-4 text-muted-foreground" />
          <Button variant="ghost" size="icon" className="h-6 w-6" aria-label={ru ? "Закрыть клан" : "Închide clanul"} onClick={onClose}><X className="h-4 w-4" /></Button>
        </div>
        {loading ? <p className="p-6 text-center text-sm text-muted-foreground">{ru ? "Загрузка…" : "Se încarcă…"}</p> : !clan ? <p className="p-6 text-center text-sm text-muted-foreground">{ru ? "Клан недоступен в EX GAMING." : "Clanul nu este disponibil în EX GAMING."}</p> : <>
          <div className="ff-clan-overview flex items-center gap-4 px-4 pb-5 pt-3">
            <StoredAvatar bucket="clan-logos" path={clan.logo_url} fallback={clan.name ?? "CL"} className="ff-clan-logo h-20 w-20" />
            <div className="min-w-0 flex-1"><h2 className="break-words text-lg leading-tight">{clan.name}</h2>
              <div className="mt-2 flex flex-wrap items-center gap-2"><span className="font-display text-lg text-gold">LV.{clan.level ?? "—"}</span><span className="flex items-center gap-1 text-lg"><Users className="h-4 w-4" />{clan.member_num ?? "—"}/{clan.capacity ?? "—"}</span></div>
              <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{clan.region}</p>
            </div>
          </div>
          <div className="ff-clan-leadership grid grid-cols-2 gap-3 border-y border-border px-4 py-4">
            <Button variant="ghost" className="h-auto flex-col gap-2 whitespace-normal p-0" disabled={!clan.captain_id} onClick={() => setLeader({ uid: clan.captain_id, nickname: clan.captain?.ff_nickname ?? null, avatar: clan.captain?.avatar_url ?? null, region: clan.captain?.ff_region ?? clan.region, clanName: clan.name })} aria-label={ru ? "Профиль лидера" : "Profilul liderului"}>
              <span className="text-[11px] uppercase text-muted-foreground">{ru ? "Лидер гильдии" : "Liderul clanului"}</span>
              <StoredAvatar bucket="avatars" path={clan.captain?.avatar_url} fallback={clan.captain?.ff_nickname ?? "?"} className="ff-id-photo h-14 w-14" />
              <span className="w-full break-words text-xs">{clan.captain?.ff_nickname ?? clan.captain_id ?? "—"}</span>
            </Button>
            <div className="flex flex-col items-center gap-2 text-center"><span className="text-[11px] uppercase text-muted-foreground">{ru ? "Очки гильдии" : "Puncte clan"}</span><Crown className="h-12 w-12 text-silver" /><span className="text-xs text-muted-foreground">{clan.points_status === "verified" && clan.points != null ? clan.points.toLocaleString() : (ru ? "Недоступно" : "Indisponibile")}</span></div>
          </div>
          <div className="px-4 py-4"><h3 className="text-sm uppercase text-gold">{ru ? "Слоган" : "Slogan"}</h3><p className="mt-2 break-words text-sm">{clan.slogan || "—"}</p>
            <Link to="/clan/$id" params={{ id: clan.id }} onClick={onClose} className="ff-clan-link mt-5 block py-2 text-center text-xs font-semibold uppercase">{ru ? "Открыть клан" : "Deschide clanul"}</Link>
          </div>
        </>}
      </div>
    </div>
    {leader && <FfProfileDialog target={leader} elevated onClose={() => setLeader(null)} />}
  </>, document.body);
}